import { DT, HZ, defaults } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { takeoffRange } from '../src/features.ts'
import { DEG, add, cross, dot, length, mad, mul, sub, unit } from '../src/math.ts'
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
    const before = sim.s.mode, frame = sim.s.rigid
    const s = sim.step(airInput(sim.s, plan, u))
    if (before === 'snow' && s.mode === 'air' && !launch) launch = { ...s }
    if (s.mode === 'air' && launch) {
      const t = (s.tick - launch.tick) * DT
      const expected = mad(launch.p, launch.vel, t)
      expected.y -= .5 * config.body.gravity * t * t
      error = Math.max(error, length(sub(expected, s.p)))
      drift = Math.max(drift, length(sub(s.momentum, launch.momentum)))
      if (before === 'air') {
        // Measure rotation from successive bases, not the integrator's reported
        // angular rate. The skew part gives 2 sin(angle) times the world axis.
        const b = s.rigid
        const skew = add(add(cross(frame.r, b.r), cross(frame.u, b.u)), cross(frame.f, b.f))
        const trace = dot(frame.r, b.r) + dot(frame.u, b.u) + dot(frame.f, b.f)
        const rate = Math.atan2(length(skew), trace - 1) / DT
        const measured = mul(unit(skew), rate), up = unit(add(frame.u, b.u))
        const M = mad(mul(measured, s.transverse), up, dot(measured, up) * (s.axial - s.transverse))
        rateError = Math.max(rateError, length(sub(M, launch.momentum)))
        if (s.air > .06 && s.air < .105) initial = rate
        if (s.air > .62 && s.air < .68) tucked = rate
      }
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
