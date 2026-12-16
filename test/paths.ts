import { DT, HZ, type Surface } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { DEG, along, clamp, dot, length, sub, type Vec } from '../src/math.ts'
import { pose, skiPoint } from '../src/pose.ts'
import { Simulation } from '../src/sim.ts'
import { slope } from '../src/terrain.ts'

export function edgePath() {
  const world = slope(0)
  const sim = new Simulation(world, { x: 0, z: 0, speed: 12.3 })
  const c = sim.config, u = { ...neutral(), edge: 45 / c.ski.maxEdge }
  const paths: Vec[][] = [[], []]
  let drift = 0, error = 0, count = 0
  for (let i = 0; i < HZ; i++) {
    const s = sim.step(u), q = pose(s, c, world)
    for (let j = 0; j < 2; j++) {
      const leg = q.legs[j], track = paths[j]
      const boot = along(leg.foot, leg.frame, .5 * c.ski.waist, -.006, 0)
      track.push(boot)
      if (i < .42 * HZ) continue
      // Use local displacements, not the model's angle-of-attack slip field.
      const direction = leg.frame.f
      const delta = sub(boot, track[i - 1])
      drift = Math.max(drift, Math.abs(delta.x * direction.z - delta.z * direction.x) / DT)
      const tail = skiPoint(leg, s, c, world, -.5)
      const edge = along(tail, leg.frame, .5 * (c.ski.waist + .032 * .25), -.006, 0)
      let best = Infinity
      for (let k = i - 18; k < i; k++) {
        const a = track[k], b = track[k + 1], segment = sub(b, a), rel = sub(edge, a)
        const along = clamp(dot(rel, segment) / dot(segment, segment))
        best = Math.min(best, Math.hypot(rel.x - along * segment.x, rel.z - along * segment.z))
      }
      error = Math.max(best, error); count++
    }
  }
  return { drift, error, count }
}

export function driftArc() {
  const sim = new Simulation(slope(13), { x: 0, z: 0, speed: 20 })
  const u = { ...neutral(), edge: .25 }
  let low = Infinity, high = 0, minSpeed = Infinity, maxSpeed = 0, minLoad = Infinity, maxLoad = 0
  for (let i = 0; i < 3 * HZ; i++) {
    const s = sim.step(u)
    if (i < HZ) continue
    low = Math.min(low, s.attack / DEG); high = Math.max(high, s.attack / DEG)
    minSpeed = Math.min(minSpeed, s.speed); maxSpeed = Math.max(maxSpeed, s.speed)
    minLoad = Math.min(minLoad, s.load); maxLoad = Math.max(maxLoad, s.load)
  }
  return { low, high, minSpeed, maxSpeed, minLoad, maxLoad, x: sim.s.p.x, z: sim.s.p.z, falls: sim.s.falls }
}
export function limitSweep() {
  const rows = []
  for (let target = 10; target <= 20; target += .5) {
    const sim = new Simulation(slope(0), { x: 0, z: 0, speed: target })
    const u = { ...neutral(), edge: 1 }
    for (let i = 0; i < HZ * .5; i++) sim.step(u)
    const s = sim.s
    rows.push({ entry: target, measured: s.speed, slip: Math.abs(s.slip), edge: s.edge / DEG, load: s.load, attack: s.attack / DEG })
  }
  return rows
}
export function timedDrop(height: number, plan: 'still' | 'absorb' | 'extend', material: Surface = 'groom') {
  const world = slope(0, material), u = neutral()
  const sim = new Simulation(world, { x: 0, z: 0, speed: 13, above: height })
  const impact = Math.sqrt(2 * height / sim.config.body.gravity)
  for (let i = 0; i < HZ * 2; i++) {
    const late = i * DT > impact - .065
    u.flex = plan === 'still' ? 0 : +(late === (plan === 'absorb'))
    const s = sim.step(u)
    if (s.impactTick >= 0) return { height, plan, efh: s.efh, speed: length(s.vel), rate: s.flexRate, landing: s.landing }
  }
  throw new Error('No touchdown on uniform slope')
}
