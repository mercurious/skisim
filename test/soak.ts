import { DT, HZ } from '../src/config.ts'
import { neutral, shape } from '../src/control.ts'
import { descent } from '../src/descent.ts'
import { along, dot, length, random } from '../src/math.ts'
import { Mountain, bottom } from '../src/mountain.ts'
import { footFrame, skiPoint } from '../src/pose.ts'
import { floorAt } from '../src/works.ts'
import { Simulation, energy, type State } from '../src/sim.ts'

const finite = (s: State) => Number.isFinite(
  s.p.x + s.p.y + s.p.z + s.speed + s.height + s.lean + s.edge + s.slip + s.load + s.efh + s.sink +
  dot(s.vel, s.vel) + dot(s.frame.f, s.frame.u) + dot(s.frame.r, s.normal) + length(s.omega) + length(s.momentum) + s.thump)

export function soak(seconds = 1200, seed = 1949) {
  const m = new Mountain(seed), rng = random(seed + 247)
  let ticks = 0, contacts = 0, recoveries = 0, falls = 0, flights = 0, randomTicks = 0, pilotTime = 0, pilotCrashes = 0
  let distance = 0, maxSpeed = 0, minHeight = Infinity, maxGain = 0, maxForwardJump = 0, maxGap = 0, worstRecovery = 0
  const surfaceTime: Record<string, number> = {}
  let highest = '', strongest = '', lowest = '', greatest = ''
  const describe = (s: State) => `${s.tick} ${s.mode} ${s.p.x.toFixed(2)},${s.p.z.toFixed(2)} (${s.snow})`
  let r = 0
  while (ticks < seconds * HZ) {
    const automatic = ticks === 0
    const feature = m.takeoffs[r++ % m.takeoffs.length]
    const start = r % 3 === 1 ? rng() * 5460 : feature.z - 22
    const x = r % 3 === 1 ? m.center(start) + (rng() - .5) * 300 : feature.x
    const drop = automatic ? undefined : { x, z: start, speed: 10 + 16 * rng() }
    const line = descent(m, drop)
    const sim = new Simulation(m, line.drop)
    const u = neutral(), goal = neutral(), c = sim.config
    const limit = (automatic ? 480 : 18) * HZ
    let e = energy(sim.s, c), oldSpeed = sim.s.speed, crashTick = -1, change = 0
    while ((sim.s.tick < limit && ticks < seconds * HZ && (!automatic || sim.s.p.z < bottom)) || sim.s.mode === 'crash') {
      const prev = sim.s.mode
      if (automatic) line.steer(sim.s, c, u)
      else {
        randomTicks++
        if (sim.s.tick >= change) {
          change = sim.s.tick + Math.floor(18 + 240 * rng())
          goal.edge = rng() * 2 - 1; goal.fore = rng() * 2 - 1; goal.flex = rng() ** 2
          goal.pitch = rng() * 2 - 1; goal.twist = (rng() * 2 - 1) * (rng() < .45 ? 1 : .24)
          goal.left = +(rng() < .14); goal.right = +(rng() < .14)
        }
        shape(u, goal, c.controls)
      }
      const s = sim.step(u)
      ticks++; distance += s.speed * DT
      surfaceTime[s.snow] = (surfaceTime[s.snow] ?? 0) + DT
      if (!finite(s)) throw new Error(`Non-finite physics: ${describe(s)}`)
      if (s.height < minHeight) { minHeight = s.height; lowest = describe(s) }
      if (prev !== 'crash' && s.mode === 'crash') { crashTick = s.tick; falls++ }
      if (prev !== 'air' && s.mode === 'air') flights++
      if (prev === 'crash' && s.mode === 'snow') {
        recoveries++
        worstRecovery = Math.max(worstRecovery, (s.tick - crashTick) * DT)
      }
      if (s.mode === 'crash' && s.tick - crashTick > 2.5 * HZ) throw new Error(`No recovery: ${describe(s)}`)
      const now = energy(s, c), gain = (now - e) / c.body.mass
      if (gain > maxGain) { maxGain = gain; strongest = describe(s) }
      if (s.speed - oldSpeed > maxForwardJump) { maxForwardJump = s.speed - oldSpeed; greatest = describe(s) }
      e = now; oldSpeed = s.speed
      maxSpeed = Math.max(maxSpeed, s.speed)
      if (s.mode !== 'snow') continue
      for (const side of [-1, 1]) {
        if ((side < 0 ? s.leftLoad : s.rightLoad) < .05) continue
        const { foot, frame } = footFrame(s, c, m, side)
        // Inspect both edges at the binding and across the running length.
        // A press can move support from the waist right into the rocker.
        const board = { foot, frame, load: side < 0 ? s.leftLoad : s.rightLoad }
        const pressed = Math.abs(s.wheelie) >= .01
        let gap = Infinity
        for (let j = -12; j <= 12; j += pressed ? 1 : 3) {
          const u = j / 12, station = skiPoint(board, s, c, m, u)
          const width = (c.ski.waist + .032 * u ** 2) * (Math.abs(j) === 12 ? .62 : 1)
          for (const edge of [-.5, .5]) {
            const p = along(station, frame, edge * width, -.006, 0)
            gap = Math.min(gap, p.y + s.sink - floorAt(m, p.x, p.z, s.platform))
          }
        }
        contacts++
        if (Math.abs(gap) > maxGap) { maxGap = Math.abs(gap); highest = describe(s) }
      }
    }
    if (automatic) {
      pilotTime = sim.s.tick * DT; pilotCrashes = sim.s.falls
      if (seconds > 480 && sim.s.p.z < bottom) throw new Error(`Did not reach lake: ${describe(sim.s)}`)
    }
  }
  return { seed, ticks, seconds: ticks * DT, randomTicks, pilotTime, pilotCrashes, distance, surfaceTime,
    maxSpeed, flights, falls, recoveries, worstRecovery, contacts, minHeight, maxGap, maxGain, maxForwardJump,
    locations: { highest, strongest, lowest, greatest } }
}
