import { hash, clamp, dot, sub, v, type Vec } from './math.ts'
import { Mountain } from './mountain.ts'
import type { State } from './sim.ts'
import type { Terrain } from './terrain.ts'

export type Prop = { type: 'fir' | 'boulder' | 'marker', p: Vec, height: number, width: number, seed: number }
export const cellSize = 8
export function propAt(t: Terrain, i: number, j: number): Prop | undefined {
  const seed = t.seed
  const n = hash(i, j, seed)
  const x = (i + .12 + .76 * hash(i, j, seed + 1)) * cellSize
  const z = (j + .09 + .82 * hash(i, j, seed + 2)) * cellSize
  if (t instanceof Mountain) {
    if (t.cleared(x, z)) return
    const clump = Math.sin(.051 * x + .018 * z + seed) * .13 + Math.sin(.09 * z) * .075
    const density = (z < 2510 ? .54 : .23) + clump
    if (n > density || Math.abs(x) > 455) return
    const h = 3.8 + 10.8 * hash(i, j, seed + 3)
    return { type: 'fir', p: v(x, t.height(x, z), z), height: h, width: h * .22, seed: (n * 1e6) | 0 }
  }
  const edge = Math.abs(x)
  if (edge < 13 || (x > 40 && x < 69) || (x < -29 && x > -69) || (x > 85 && x < 119)) return
  const type = edge < 17 ? 'marker' : n < .13 ? 'boulder' : 'fir'
  if (n > .68) return
  const h = type === 'marker' ? 1.74 : type === 'fir' ? 4.5 + 11 * hash(i, j, seed + 3) : 1.1 + 1.6 * hash(i, j, seed + 3)
  return { type, p: v(x, t.height(x, z), z), height: h, width: type === 'marker' ? .032 : type === 'fir' ? .23 * h : 1.2 * h, seed: (n * 1e6) | 0 }
}
export function trunk(t: Terrain, s: State) {
  if (!(t instanceof Mountain) || s.mode === 'crash') return
  const tower = t.works.tower(s.p.z)
  if (tower && Math.abs(tower.x - s.p.x) < .9 && s.p.y < tower.y + 13.6) {
    const dx = s.p.x - tower.x, dz = s.p.z - tower.z, d = Math.hypot(dx, dz)
    if (d < .84 && d > .001) {
      const n = v(dx / d, 0, dz / d), closing = -dot(n, s.vel)
      if (closing > 0) return { n, closing }
    }
  }
  if (t.cleared(s.p.x, s.p.z)) return
  // Placement is inset at least 72 cm from each cell boundary. This is wider
  // than the sum of a trunk and a skier radius, so only this cell can hit.
  const obj = propAt(t, Math.floor(s.p.x / cellSize), Math.floor(s.p.z / cellSize))
  if (!obj || s.p.y > obj.p.y + obj.height) return
  const dx = s.p.x - obj.p.x, dz = s.p.z - obj.p.z
  const d = Math.hypot(dx, dz)
  if (d >= .255 + .024 * obj.height || d < .001) return
  const n = v(dx / d, 0, dz / d)
  const closing = -dot(n, s.vel)
  if (closing > 0) return { n, closing }
}
export function nearby(t: Terrain, s: State) {
  const i = Math.floor(s.p.x / cellSize), j = Math.floor(s.p.z / cellSize)
  let near = 0, side = 0
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    const obj = propAt(t, a, b)
    if (!obj) continue
    const offset = sub(obj.p, s.p)
    const dist = Math.hypot(offset.x, offset.z)
    const pass = clamp(1 - dist / 10) ** 2 * Math.min(1, obj.height * .21)
    if (pass > near) { near = pass; side = clamp(dot(offset, s.frame.r) / 2, -1, 1) }
  }
  if (t.works && s.platform < 0) {
    const item = t.works.nearest(s.p.x, s.p.z)
    const pass = clamp(1 - item.dist / 11) ** 2
    if (pass > near) { near = pass; side = item.side }
  }
  return { near, side }
}
