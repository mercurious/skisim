import { DT, type Settings } from './config.ts'
import { neutral, type Intent } from './control.ts'
import { clamp, heading, smooth, wrap } from './math.ts'
import type { State } from './sim.ts'

export type Line = { center: number, width: number, period: number, targetSpeed: number, phase?: number }
export const cruising: Line = { center: 0, width: 6, period: 5.1, targetSpeed: 16 }
// Follow a moving target in the fall-line frame. Preview distance and cross-track
// feedback reduce as the pilot slows, so the controller can start from rest.
export function pilot(s: State, c: Settings, line: Line = cruising, out: Intent = neutral()) {
  const t = s.tick * DT
  const w = 2 * Math.PI / line.period
  const phase = w * t + (line.phase ?? -Math.PI / 2)
  const amp = line.width * smooth(1, 10, s.speed)
  const error = line.center + amp * Math.sin(phase) - s.p.x
  const vx = amp * w * Math.cos(phase) + error * .93
  const target = Math.asin(clamp(vx / Math.max(4, s.speed), -.89, .89))
  const turn = wrap(target - heading(s.vel))
  const feed = -amp * w * w * Math.sin(phase) / c.body.gravity
  const request = turn * (1.38 + s.speed * .053) + feed * .62
  out.edge = clamp(request, -.88, .88)
  out.fore = .12 * Math.abs(out.edge)
  const brake = smooth(line.targetSpeed + .4, line.targetSpeed + 7, s.speed)
  out.twist = Math.tanh(5 * request) * brake * .84
  out.flex = .34 * smooth(2, 10, line.targetSpeed - s.speed)
  out.pitch = out.left = out.right = 0
  return out
}
