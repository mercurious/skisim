import type { Surface } from './config.ts'
import { DEG, clamp, smooth } from './math.ts'
import type { Terrain } from './terrain.ts'

// Integral of a C1 change of grade. Both ends join straight segments with
// continuous slope and curvature. Argument is horizontal distance in metres.
export function easement(d: number, width: number) {
  if (d <= 0) return 0
  if (d >= width) return d - .5 * width
  const u = d / width
  return width * u ** 3 * (1 - .5 * u)
}
export interface Jump {
  approach: number, takeoff: number, ramp: number, deck: number, knuckle: number, landing: number, runout: number, speed: number
}
export const table: Jump = { approach: 13, takeoff: 25, ramp: 21, deck: 20, knuckle: 1.02, landing: 31, runout: 12, speed: 16 }
export function jumpHeight(d: number, j: Jump = table) {
  const rise = Math.tan(j.takeoff * DEG), start = -Math.tan(j.approach * DEG)
  const pitch = Math.tan(j.landing * DEG), end = Math.tan(j.runout * DEG)
  if (d < 0) {
    const entry = -j.ramp - 1.45
    return start * d + (rise - start) * (easement(d - entry, j.ramp) + entry + .5 * j.ramp)
  }
  // A rounded lip, downswept table and curved knuckle, then a long landing.
  const edge = .82, down = .093
  const y = rise * d - (down + rise) * easement(d, edge) + down * easement(d - 12, 3)
  const deck = y + (down * 13.5 - (down + rise) * .5 * edge - j.knuckle) * smooth(1, 14, d)
  return deck - pitch * easement(d - j.deck + 2.4, 4.8) + (pitch - end) * easement(d - j.deck - 24, 24)
}
export function takeoffRange(seed: number, jump = table, snow: Surface = 'groom'): Terrain {
  return {
    seed,
    height(x, z) {
      const flank = smooth(6, 17, Math.abs(x))
      const path = jumpHeight(z, jump)
      const d = clamp(z, -43, 76)
      return path + flank * (-.267 * d - 4.4 - (d === z ? path : jumpHeight(d, jump)))
    },
    kind: x => Math.abs(x) > 13 ? 'powder' : snow,
  }
}
export function cliffRange(height = 6, pitch = 35, snow: Surface = 'groom', speed = 12, seed = 1949): Terrain {
  const slope = Math.tan(pitch * DEG)
  const range = ballisticDistance(speed, -Math.atan(.015), height)
  // Both surfaces pass through the ballistic target. Cut the approach back
  // under the arc: extending the inclined plane uphill would case the ledge.
  const entry = range - 9.5
  return {
    seed,
    height(_, z) {
      const above = -.015 * Math.min(z, 0)
      const lower = -height - slope * (entry + 3.5 + easement(z - entry, 7) - range)
      return above + (lower - above) * smooth(0, 1.2, z) + (slope - .17) * easement(z - range - 17, 16)
    },
    kind: (_, z) => z < 1.2 ? 'groom' : snow,
  }
}
export function ballisticDistance(speed: number, angle: number, dh: number, g = 9.81) {
  const up = speed * Math.sin(angle)
  return speed * Math.cos(angle) * (up + Math.sqrt(Math.max(0, up * up + 2 * g * dh))) / g
}
export function lipTime(z: number, velocity: number) { return clamp(-z / Math.max(.01, velocity), 0, 100) }
