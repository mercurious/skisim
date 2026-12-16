import { DT, HZ, defaults } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { takeoffRange } from '../src/features.ts'
import { DEG, dot, length, mad, sub, v } from '../src/math.ts'
import { airInput, natural, type Throw } from '../src/sets.ts'
import { Simulation, type State } from '../src/sim.ts'

export function measureThrow(changes: Partial<Throw>, reflex = .86, capture?: (s: State) => void) {
  const plan = { ...natural, ...changes }
  const config = defaults()
  config.body.reflex = reflex
  const sim = new Simulation(takeoffRange(1949), { x: 0, z: -40, speed: plan.speed, switch: plan.backwards }, config)
  const u = neutral()
  let launch: State | undefined
  let error = 0, drift = 0, rateError = 0, initial = 0, tucked = 0, peak = 0
  let last = sim.s
  for (let i = 0; i < 8 * HZ; i++) {
    const before = sim.s.mode
    const s = sim.step(airInput(sim.s, plan, u))
    if (before === 'snow' && s.mode === 'air' && !launch) launch = { ...s }
    if (s.mode === 'air' && launch) {
      const t = (s.tick - launch.tick) * DT
      const expected = mad(launch.p, launch.vel, t)
      expected.y -= .5 * config.body.gravity * t * t
      error = Math.max(error, length(sub(expected, s.p)))
      drift = Math.max(drift, length(sub(s.momentum, launch.momentum)))
      if (s.air > .01) {
        const axial = dot(s.omega, s.rigid.u)
        const M = mad(v(s.omega.x * s.transverse, s.omega.y * s.transverse, s.omega.z * s.transverse), s.rigid.u, axial * (s.axial - s.transverse))
        rateError = Math.max(rateError, length(sub(M, s.momentum)))
      }
      if (s.air > .06 && s.air < .105) initial = length(s.omega)
      if (s.air > .62 && s.air < .68) tucked = length(s.omega)
      peak = Math.max(peak, s.height)
    }
    capture?.(s)
    last = s
    if (s.impactTick >= 0) break
  }
  if (!launch || last.impactTick < 0) throw new Error(`no complete flight; z=${last.p.z}, mode=${last.mode}`)
  return {
    speed: launch.speed, duration: last.lastAir, z: last.p.z, peak, launchTick: launch.tick, landingTick: last.tick,
    flip: last.rotations.x / DEG, spin: last.rotations.y / DEG, roll: last.rotations.z / DEG,
    raw: last.rawError / DEG, trimmed: last.error / DEG, efh: last.efh, landing: last.landing, switch: last.switch,
    momentum: launch.momentum, error, drift, rateError, initial, tucked, ratio: tucked / initial,
  }
}
