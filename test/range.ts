import { DT, HZ, type Surface } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { heading, TAU, wrap } from '../src/math.ts'
import { energy, Simulation } from '../src/sim.ts'
import { range, slope, wave } from '../src/terrain.ts'

export function terminal(flex: number) {
  const sim = new Simulation(slope(30), { x: 0, z: 0, speed: 1 })
  const u = { ...neutral(), flex }
  let maxGain = -Infinity, E = energy(sim.s, sim.config)
  for (let i = 0; i < 90 * HZ; i++) {
    const current = energy(sim.step(u), sim.config)
    maxGain = Math.max(maxGain, current - E)
    E = current
  }
  return { speed: sim.s.speed, maxGain }
}
export function turn(snow: Surface, speed: number, fore = 0) {
  const sim = new Simulation(slope(0, snow), { x: 0, z: 0, speed })
  const u = { ...neutral(), edge: 45 / sim.config.ski.maxEdge, fore }
  let travel = 0, arc = 0, slip = 0, rate = 0, start = 0, peak = 0, oldSlip = 0
  for (let i = 0; i < HZ; i++) {
    const previous = heading(sim.s.vel)
    const s = sim.step(u)
    if (start === 0 && s.lateral > 2) start = s.tick * DT
    rate = Math.max(rate, Math.abs(oldSlip - s.slip))
    oldSlip = s.slip
    peak = Math.max(peak, Math.abs(s.slip))
    if (i >= HZ * .3) {
      arc += wrap(heading(s.vel) - previous)
      travel += s.speed * DT
      slip = Math.max(slip, Math.abs(s.slip))
    }
  }
  return { radius: travel / arc, slip, peak, rate, speed: sim.s.speed, start, edge: sim.s.edge, arc }
}
export function linked() {
  const sim = new Simulation(slope(9), { x: 0, z: 0, speed: 14 })
  const u = neutral()
  let maxDelta = 0, prior = sim.s.load
  const turns = []
  for (let turn = 0; turn < 6; turn++) {
    let min = Infinity, max = 0, outside = 0, apex = 0
    for (let i = 0; i < 2 * HZ; i++) {
      u.edge = .89 * Math.sin(sim.s.tick * DT * TAU / 4)
      const s = sim.step(u)
      maxDelta = Math.max(maxDelta, Math.abs(s.load - prior))
      prior = s.load
      if (i > HZ * 1.5) min = Math.min(min, s.load)
      if (i > .5 * HZ && i < 1.5 * HZ && s.load > max) {
        max = s.load
        outside = (u.edge > 0 ? s.leftLoad : s.rightLoad) / s.load
        apex = s.speed
      }
    }
    turns.push({ min, max, outside, apex })
  }
  return { turns, maxDelta }
}
export function roller(mode: 'passive' | 'flex' | 'pump' | 'tuck') {
  const sim = new Simulation(range(1949, 5), { x: 55, z: 0, speed: 14.5 })
  const u = neutral()
  let air = 0, compression = 0, highest = 0, minimumPressure = Infinity, unweighted = 0
  while (sim.s.p.z < 125 && sim.s.tick < 20 * HZ) {
    const phase = (sim.s.p.z - wave.start) * TAU / wave.period
    u.flex = mode === 'pump' ? .48 + .41 * Math.sin(phase - .65) : mode === 'flex' ? .67 : mode === 'tuck' ? 1 : 0
    const s = sim.step(u)
    if (s.mode === 'air') air += DT
    minimumPressure = Math.min(minimumPressure, s.pressure)
    if (!s.pressure) unweighted += DT
    compression = Math.max(compression, s.load)
    highest = Math.max(highest, s.height)
  }
  return { exit: sim.s.speed, air, compression, highest, minimumPressure, unweighted, z: sim.s.p.z }
}
export function powder(speed: number) {
  const sim = new Simulation(slope(5, 'powder'), { x: 0, z: 0, speed })
  const u = neutral()
  for (let i = 0; i < HZ; i++) sim.step(u)
  return sim.s.sink
}
