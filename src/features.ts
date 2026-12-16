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
export const parkGrade = .239
export const table: Jump = { approach: 13, takeoff: 25, ramp: 21, deck: 20, knuckle: 1.02, landing: 31, runout: 94, speed: 16 }
function tableProfile(j: Jump) {
  const rise = Math.tan(j.takeoff * DEG), start = -Math.tan(j.approach * DEG)
  const pitch = Math.tan(j.landing * DEG)
  const entry = -j.ramp - 1.45, edge = .82, down = .062
  const approach = (d: number) => start * d + (rise - start) * (easement(d - entry, j.ramp) + entry + .5 * j.ramp)
  // Keep the nominal intersection and tangent. Round the approach underneath
  // short flights and increase pitch progressively for longer flights.
  const a = 9.81 / (2 * (j.speed * Math.cos(j.takeoff * DEG)) ** 2)
  const hit = (rise + pitch + Math.sqrt((rise + pitch) ** 2 - 4 * a * (pitch * j.deck - j.knuckle))) / (2 * a)
  const finish = hit + 12.5, bend = .86 * a
  const steepest = pitch + bend * (finish - hit)
  const apron = (d: number) => -j.knuckle - pitch * (d - j.deck)
    - .5 * bend * ((d - hit) ** 2 - Math.max(0, d - finish) ** 2)
  const roll = pitch + bend * (j.deck - hit) - down
  const width = 2 * ((down + rise) * .5 * edge - down * j.deck - apron(j.deck)) / roll
  // Two eased grades rejoin the inrun at both its height and its slope.
  // Merely fading the height difference would build a second lip at the join.
  const exit = finish + 1, compression = 23, release = j.runout - exit - compression
  const fall = apron(exit) - (approach(-40) - parkGrade * (j.runout + 40))
  const middle = (2 * fall - steepest * compression - parkGrade * release) / (compression + release)
  return (d: number) => {
    if (d < 0) return approach(d)
    if (d < j.deck) return rise * d - (down + rise) * easement(d, edge) - roll * easement(d - j.deck + width, width)
    if (d <= exit) return apron(d)
    return apron(exit) - steepest * (d - exit) + (steepest - middle) * easement(d - exit, compression)
      + (middle - parkGrade) * easement(d - exit - compression, release)
  }
}
export const jumpHeight = tableProfile(table)
export function takeoffRange(seed: number, jump = table, snow: Surface = 'groom'): Terrain {
  const profile = jump === table ? jumpHeight : tableProfile(jump)
  return {
    seed,
    height(x, z) {
      const flank = smooth(6, 17, Math.abs(x))
      const path = profile(z)
      const d = clamp(z, -43, 76)
      return path + flank * (-.267 * d - 4.4 - (d === z ? path : profile(d)))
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
