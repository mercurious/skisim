import { ballisticDistance, easement, jumpHeight, table } from './features.ts'
import { DEG, clamp, mix, smooth, TAU } from './math.ts'
import type { Surface } from './config.ts'
import type { Terrain } from './terrain.ts'

export type FeatureKind = 'cornice' | 'cliff' | 'wind lip' | 'pillow' | 'cat track' | 'roller' | 'table' | 'quarter' | 'roof' | 'rail' | 'box'
export interface Takeoff {
  id: string, type: FeatureKind, x: number, z: number, alongX: boolean, speed: number,
  pitch: number, width: number, drop: number, landing: number, surface: Surface, deck?: number
}
export interface Patch {
  takeoffs: Takeoff[]
  x: number, z: number, half: number, feather: number, start: number, end: number, side: boolean,
  ramp: number, runout: number, cant: number, surface: Surface,
  profile: (distance: number) => number
}
export interface Shape {
  type: FeatureKind, x: number, z: number, width: number, speed: number, pitch: number,
  grade: number, drop: number, surface: Surface, side?: boolean, cant?: number, count?: number
}
const g = 9.81

// Design backwards from a target intersection. Its normal is tilted away from
// the incoming velocity by asin(sqrt(2g EFH)/v). The shelf ends before it.
export function shape(t: Terrain, id: string, s: Shape): Patch {
  const { type, x, z, width, speed, pitch, grade, drop, surface, side = false, cant = 0 } = s
  const takeoff = { id, type, x, z, alongX: side, speed, pitch, width, drop, landing: 0, surface }
  const foot = t.height(x, z)
  const border = { x, z, half: width / 2, feather: Math.min(22, 8 + width / 3), side, cant, surface }
  if (type === 'table') {
    // Ballistic similarity: the next deck grows as v², not v. Lengthening
    // the ramp in the same proportion also preserves transition loading.
    const k = (speed / table.speed) ** 2
    const anchor = t.height(x, z - 40 * k) - k * jumpHeight(-40)
    return { ...border, start: -40 * k - 24, end: 69 * k + 28, ramp: 24, runout: 28,
      profile: d => anchor + k * jumpHeight(d / k), takeoffs: [{ ...takeoff, landing: table.landing }] }
  }
  if (type === 'roller') {
    const count = s.count ?? 4, length = 23, extent = (count - 1) * length
    const takeoffs = Array.from({ length: count }, (_, i) => ({ ...takeoff, id: `${id}.${i + 1}`,
      z: z + length * i, pitch: -Math.atan(grade) / DEG, landing: Math.atan(grade) / DEG }))
    return { ...border, start: -27, end: extent + 28, ramp: 17, runout: 17, takeoffs,
      profile: d => foot - grade * d + drop * Math.cos(d * TAU / length) }
  }
  const theta = pitch * DEG, q = Math.tan(theta)
  const target = type === 'quarter' ? 2.2 : type === 'cat track' ? 1.6 : type === 'wind lip' ? 4.5 : drop * 1.35
  const distance = ballisticDistance(speed, theta, target)
  const forward = speed * Math.cos(theta)
  const vertical = Math.sqrt((speed * Math.sin(theta)) ** 2 + 2 * g * target)
  const desired = type === 'cat track' ? .24 : type === 'pillow' ? .34 : type === 'quarter' ? 1.05 : .72
  const angle = Math.atan2(vertical, forward) - Math.asin(Math.sqrt(2 * g * desired) / Math.hypot(forward, vertical))
  const downhill = Math.tan(angle)
  takeoff.landing = angle / DEG
  const deck = distance - (target - drop) / downhill
  const easing = clamp(deck * .4, 1.4, 4)
  const ramp = side ? 8 : type === 'pillow' ? 11 : 23
  const landing = side ? 3.1 : 9.5
  const exit = side ? 6 : 18
  const fade = type === 'pillow' ? 13 : side ? 23 : 31
  const start = -ramp - fade, end = distance + landing + exit + fade
  const lip = type === 'cliff' || type === 'cornice' ? 1.64 : .86
  const section = (d: number) => {
    const approach = q * d + (q + grade) * easement(-d - .85, ramp)
    if (d <= 0) return approach
    const slope = -drop - downhill * easement(d - deck + .5 * easing, easing)
      + (downhill - grade) * easement(d - distance - landing, exit)
    return mix(approach, slope, smooth(0, lip, d))
  }
  const lead = -grade * start - section(start), tail = -grade * end - section(end)
  const offset = side ? -section(start) : clamp(.53 * lead + .47 * tail, -6, 6)
  return { ...border, start, end, ramp: fade, runout: fade, takeoffs: [takeoff], profile: d => foot + offset + section(d) }
}

export function coverage(p: Patch, x: number, z: number) {
  const cross = p.side ? z - p.z : x - p.x
  if (Math.abs(cross) >= p.half + p.feather) return 0
  const d = (p.side ? x - p.x : z - p.z) - p.cant * cross
  if (d <= p.start || d >= p.end) return 0
  return smooth(p.half + p.feather, p.half, Math.abs(cross)) * smooth(p.start, p.start + p.ramp, d) * smooth(p.end, p.end - p.runout, d)
}
