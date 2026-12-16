import { hash, clamp, dot, sub, v, type Vec } from './math.ts'
import type { State } from './sim.ts'
import type { Terrain } from './terrain.ts'

export type Prop = { type: 'fir' | 'boulder' | 'marker', p: Vec, height: number, width: number, seed: number }
export const cellSize = 8
export function propAt(t: Terrain, i: number, j: number): Prop | undefined {
  const seed = t.seed
  const n = hash(i, j, seed)
  const x = (i + .12 + .76 * hash(i, j, seed + 1)) * cellSize
  const z = (j + .09 + .82 * hash(i, j, seed + 2)) * cellSize
  const edge = Math.abs(x)
  if (edge < 13 || (x > 40 && x < 69) || (x < -29 && x > -69) || (x > 85 && x < 119)) return
  const type = edge < 17 ? 'marker' : n < .13 ? 'boulder' : 'fir'
  if (n > .68) return
  const h = type === 'marker' ? 1.74 : type === 'fir' ? 4.5 + 11 * hash(i, j, seed + 3) : 1.1 + 1.6 * hash(i, j, seed + 3)
  return { type, p: v(x, t.height(x, z), z), height: h, width: type === 'marker' ? .032 : type === 'fir' ? .23 * h : 1.2 * h, seed: (n * 1e6) | 0 }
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
  return { near, side }
}
