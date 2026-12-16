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
    return { ...border, start: -40 * k - 24, end: table.runout * k + 28, ramp: 24, runout: 28,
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
  // For big drops design the beginning of the apron for a slower line.
  // Otherwise a short flight lands on a nearly horizontal shelf before the
  // snow has rolled over to meet the trajectory.
  const cliff = type === 'cliff' || type === 'cornice'
  const entrySpeed = cliff ? speed * .87 : speed
  const target = cliff ? drop + Math.min(2.25, drop * .24) : type === 'quarter' ? 3.35 :
    type === 'cat track' ? 1.6 : type === 'wind lip' ? 4.5 : drop * 1.35
  const distance = ballisticDistance(entrySpeed, theta, target)
  const forward = entrySpeed * Math.cos(theta)
  const vertical = Math.sqrt((entrySpeed * Math.sin(theta)) ** 2 + 2 * g * target)
  const desired = cliff ? .85 : type === 'cat track' ? .24 : type === 'pillow' ? .34 : type === 'quarter' ? 1.05 : .72
  const angle = Math.atan2(vertical, forward) - Math.asin(Math.sqrt(2 * g * desired) / Math.hypot(forward, vertical))
  const downhill = Math.tan(angle)
  takeoff.landing = angle / DEG
  const deck = distance - (target - drop) / downhill
  const easing = cliff ? 1.65 * (distance - deck) : clamp(deck * .4, 1.4, 4)
  // Constant-radius walls avoid a spike in normal acceleration at the
  // bottom of the transition. Leave a short tangent before the unsupported lip.
  const radius = side ? 1.52 * speed * speed / g : 0
  const span = radius * Math.sin(theta), tangent = .42
  const base = radius * Math.cos(theta) - radius - tangent * q
  const ramp = side ? span + tangent + 8 : type === 'pillow' ? 11 : 23
  const exit = side ? 6 : 18
  const fade = type === 'pillow' ? 13 : side ? 23 : 31
  const lip = cliff ? 1.64 : .86
  let last = distance, bend = 0
  if (cliff) {
    const vz = speed * Math.cos(theta)
    bend = .27 * g / (vz * vz)
    // Intersection of the faster parabola with the curved apron. Do not
    // start flattening the slope until the long trajectory also touches.
    const a = .5 * (g / (1.114 * vz) ** 2 - bend)
    const b = q + downhill - bend * distance
    const c = target - downhill * distance + .5 * bend * distance ** 2
    last = (b + Math.sqrt(b * b + 4 * a * c)) / (2 * a)
  }
  const runout = last + (cliff ? 2 : side ? 3.1 : 9.5)
  const finalSlope = downhill + bend * (last - distance)
  const start = -ramp - fade, end = runout + exit + fade
  const section = (d: number) => {
    if (side && d < -tangent) {
      const u = Math.max(0, span + tangent + d)
      return base + radius - Math.sqrt(radius * radius - u * u)
    }
    const approach = q * d + (q + grade) * easement(-d - .85, ramp)
    if (d <= 0) return approach
    const slope = -drop - downhill * easement(d - deck + .5 * easing, easing)
      - .5 * bend * (Math.max(0, d - distance) ** 2 - Math.max(0, d - last) ** 2)
      + (finalSlope - grade) * easement(d - runout, exit)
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
