import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { pilot } from '../src/pilot.ts'
import { Clock, Session } from '../src/session.ts'
import { range, slope } from '../src/terrain.ts'
import { Simulation } from '../src/sim.ts'
import { linked, powder, roller, terminal, turn } from './range.ts'
import { driftArc, edgePath, limitSweep } from './paths.ts'

test('a minute of measured pilot inputs replays identically at dissimilar display cadences', () => {
  const run = new Session(range(213), { x: 0, z: 0, speed: 6 })
  const u = neutral()
  let lo = 0, hi = 0
  for (let i = 0; i < 60 * HZ; i++) {
    const s = run.advance(pilot(run.state, run.sim.config, undefined, u))
    lo = Math.min(lo, s.p.x); hi = Math.max(hi, s.p.x)
  }
  const final = structuredClone(run.state)
  assert.ok(lo < -4 && hi > 4 && lo > -12 && hi < 12 && final.p.z > 600)
  for (const fps of [30, 59, 120, 165]) {
    run.replay()
    const clock = new Clock()
    for (let i = 0; i < 60 * fps; i++) clock.advance(1 / fps, () => run.advance(u))
    assert.deepEqual(run.state, final)
  }
})

test('30° steady descent: drag sets the two terminal speeds; no energy creation', t => {
  const a = terminal(0), b = terminal(1)
  t.diagnostic(JSON.stringify({ standing: a, tuck: b }))
  assert.ok(a.speed > 35 && a.speed < 40 && Math.abs(b.speed - 60) < 2)
  assert.ok(a.maxGain <= 0 && b.maxGain <= 0)
})

test('measured path curvature under 45° edge, then progressive shear at speed and on ice', t => {
  const clean = turn('groom', 12.3), fast = turn('groom', 23), ice = turn('ice', 12.3)
  t.diagnostic(JSON.stringify({ clean, fast, ice }))
  const ideal = 20 * Math.cos(Math.PI / 4)
  assert.ok(Math.abs(clean.radius / ideal - 1) < .25 && clean.slip < .3 && clean.arc > .45)
  assert.ok(turn('groom', 10, .5).radius < turn('groom', 10, -.5).radius)
  for (const skid of [fast, ice]) {
    assert.ok(skid.slip > 1 && skid.rate < .16 && skid.radius > 1.4 * ideal)
    assert.ok(skid.speed < (skid === ice ? 12.3 : 23) - .8)
  }
})

test('the carve follows each actual boot path; a fast feathered edge settles into a long drift', t => {
  const path = edgePath(), drift = driftArc(), curve = limitSweep()
  t.diagnostic(JSON.stringify({ path, drift }))
  assert.ok(path.drift < .3 && path.error < .03)
  assert.ok(drift.minSpeed > 19 && drift.maxSpeed < 22 && drift.falls === 0 && drift.x > 12)
  assert.ok(drift.low > 2 && drift.high < 8 && drift.high - drift.low < 2)
  assert.ok(curve[0].slip < .3 && curve.at(-1)!.slip > 1)
  assert.ok(curve.some(x => x.measured > 12 && x.measured < 16 && x.slip > .3))
})

test('six linked turns pass smoothly from unloading into outside-ski pressure', t => {
  const line = linked()
  t.diagnostic(JSON.stringify(line))
  for (const { min, max, outside } of line.turns) {
    assert.ok(min < .8 && max > 1.5 && max < 2.5 && outside > .7)
  }
  assert.ok(line.maxDelta < .19)
})

test('pumping beats passive gliding and a constant tuck; flex absorbs the same rollers', t => {
  const passive = roller('passive'), pump = roller('pump'), flex = roller('flex'), tuck = roller('tuck')
  t.diagnostic(JSON.stringify({ passive, pump, flex, tuck }))
  assert.ok(pump.exit > passive.exit + .5 && pump.exit > tuck.exit + .1)
  for (const run of [passive, pump, flex, tuck]) assert.ok(run.z >= 125)
  assert.ok(passive.air > .15 && flex.air === 0 && flex.compression < passive.compression)
  assert.ok(flex.minimumPressure > 0 && flex.unweighted === 0)
})

test('a traverse that runs uphill reverses into switch without reversing the skis', () => {
  const run = new Simulation(slope(16), { x: 0, z: 0, speed: 4, yaw: Math.PI })
  const u = neutral()
  for (let i = 0; i < 4 * HZ; i++) run.step(u)
  assert.ok(run.s.switch && run.s.vel.z > 4 && run.s.frame.f.z < -.91)
})

test('switch leaves the turn direction unchanged but moves the load to the other physical boot', () => {
  const terrain = slope(7)
  const regular = new Simulation(terrain, { x: 0, z: 0, speed: 13 })
  const backwards = new Simulation(terrain, { x: 0, z: 0, speed: 13, switch: true })
  const u = { ...neutral(), edge: .74 }
  for (let i = 0; i < HZ * .55; i++) { regular.step(u); backwards.step(u) }
  assert.ok(regular.s.leftLoad > 1 && backwards.s.rightLoad > 1)
  assert.ok(Math.abs(regular.s.p.x - backwards.s.p.x) < .002)
})

test('the shoulders can slew a flat ski around a loaded shovel or tail', () => {
  for (const fore of [-1, 1]) {
    const sim = new Simulation(slope(6), { x: 0, z: 0, speed: 13 })
    const u = { ...neutral(), fore, twist: .9 }
    let lift = 0, pivot = 0
    for (let i = 0; i < HZ; i++) {
      const s = sim.step(u)
      lift = Math.max(lift, s.wheelie * fore)
      pivot = Math.max(pivot, Math.abs(s.butter))
    }
    assert.ok(lift > .9 && pivot > Math.PI * .75)
  }
})

test('powder: speed produces planing and the bank sets up later than on the piste', t => {
  const deep = powder(3), fast = powder(21)
  const bank = turn('powder', 12.3), groom = turn('groom', 12.3)
  t.diagnostic(JSON.stringify({ deep, fast, powderStart: bank.start, groomStart: groom.start }))
  assert.ok(deep > .2 && fast < .1 && bank.start > groom.start + .08)
})
