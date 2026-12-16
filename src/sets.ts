import type { Intent } from './control.ts'
import { lipTime } from './features.ts'
import { smooth } from './math.ts'
import type { State } from './sim.ts'

// Recording fixtures, never called from player controls. Values are joint intent,
// not angular velocities. Once airborne even the pilot can only change shape.
export interface Throw {
  speed: number, hips: number, shoulders: number, wind: number, edge: number,
  tuck: number, grab: number, open: number, backwards: boolean
}
export const natural: Throw = { speed: 19.6, hips: 0, shoulders: 0, wind: 0, edge: 0, tuck: 0, grab: 0, open: 1.52, backwards: false }
export const throws: Record<string, Throw> = {
  jump: natural,
  backflip: { ...natural, hips: -.85, shoulders: -.85, tuck: 1, grab: 1 },
  frontflip: { ...natural, hips: .81, shoulders: .81, tuck: 1 },
  spin: { ...natural, hips: -.2, shoulders: -.2, wind: .85, tuck: 1 },
  offaxis: { ...natural, hips: .7, shoulders: .7, wind: .85, tuck: 1 },
  switch: { ...natural, backwards: true, wind: .45, tuck: 1 },
}
export const under: Record<string, Partial<Throw>> = {
  backflip: { hips: -.64, shoulders: -.64 }, frontflip: { hips: .605, shoulders: .605 }, spin: { wind: .65 },
  offaxis: { hips: .54, shoulders: .54, wind: .73 }, switch: { wind: .23 },
}
export function airInput(s: State, plan: Throw, out: Intent, lip = 0) {
  const lead = lipTime(s.p.z - lip, s.vel.z)
  const timing = smooth(.54, .16, lead)
  const onRamp = s.mode === 'snow' && s.p.z < lip + .8
  const active = (onRamp || (s.mode === 'air' && s.air < .05)) ? timing : 0
  const compact = s.mode === 'air' ? smooth(.14, .34, s.air) * smooth(plan.open + .18, plan.open, s.air) : 0
  out.fore = active * plan.hips
  out.pitch = active * plan.shoulders + compact * .23 * Math.abs(plan.grab)
  out.twist = plan.wind * active * (-.67 + 1.67 * smooth(.26, .022, lead))
  out.edge = active * plan.edge
  out.flex = plan.tuck * compact
  out.left = Math.max(0, -plan.grab * compact)
  out.right = Math.max(0, plan.grab * compact)
  return out
}
