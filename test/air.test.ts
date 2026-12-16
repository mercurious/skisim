import test from 'node:test'
import assert from 'node:assert/strict'
import { Camera } from '../src/camera.ts'
import { HZ, defaults } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { cliffRange, takeoffRange } from '../src/features.ts'
import { line } from '../src/lines.ts'
import { DEG, dot, heading, length, sub, wrap } from '../src/math.ts'
import { pose } from '../src/pose.ts'
import { Session } from '../src/session.ts'
import { throws, under } from '../src/sets.ts'
import { Simulation } from '../src/sim.ts'
import { slope } from '../src/terrain.ts'
import { measureThrow } from './air.ts'
import { timedDrop } from './paths.ts'
import { keys } from './keyboard.ts'

test('20 m table: translation follows the parabola and tuck rate follows measured inertia', t => {
  const jump = measureThrow({}), spin = measureThrow(throws.backflip)
  t.diagnostic(JSON.stringify({ jump, spin }))
  assert.ok(Math.abs(jump.speed - 16) < .5 && Math.abs(jump.duration - 2) < .12)
  assert.ok(jump.z > 20 && jump.landing === 'clean')
  assert.ok(spin.error / spin.z < .02 && spin.drift / length(spin.momentum) < .01)
  assert.ok(Math.abs(spin.ratio / defaults().flight.flipRatio - 1) < .01)
})
for (const name of ['backflip', 'frontflip', 'spin', 'offaxis', 'switch']) {
  test(`${name}: full setting lands; a quarter turn short crashes`, t => {
    const spec = line(name), run = new Session(spec.terrain, spec.drop)
    let lowest = 1, yaw = 0, last = 0, airborne = false, grabFrames = 0
    const u = neutral()
    for (let i = 0; i < HZ * 5; i++) {
      const s = run.advance(spec.steer(run.state, run.sim.config, u))
      if (s.mode !== 'air') continue
      lowest = Math.min(lowest, s.frame.u.y)
      const h = heading(s.frame.f)
      if (airborne) yaw += wrap(h - last) / DEG
      last = h; airborne = true
      if (s.grabR === 1) {
        const { hand, foot, frame, shoulder } = pose(s, run.sim.config, spec.terrain).legs[1]
        const reach = sub(hand, foot)
        assert.ok(Math.abs(dot(reach, frame.u)) < .05 && Math.abs(dot(reach, frame.r)) < .08)
        assert.ok(dot(reach, frame.f) > .2 && length(sub(hand, shoulder)) < .68)
        grabFrames++
      }
    }
    const final = structuredClone(run.state)
    run.replay()
    while (!run.ended) run.advance(u)
    assert.deepEqual(run.state, final)
    const full = measureThrow(throws[name]), short = measureThrow({ ...throws[name], ...under[name] })
    t.diagnostic(JSON.stringify({ full, short: { raw: short.raw, trimmed: short.trimmed, landing: short.landing }, yaw, lowest, grabFrames }))
    assert.equal(full.landing, 'clean')
    assert.equal(final.falls, 0)
    assert.ok(full.rateError < .01 * length(full.momentum))
    assert.ok(Math.abs(short.raw - 90) < 7 && short.landing === 'crash')
    if (name === 'backflip') assert.ok(lowest < -.95 && full.flip < -300 && grabFrames > .5 * HZ)
    if (name === 'frontflip') assert.ok(lowest < -.95 && full.flip > 400 && !full.switch)
    if (name === 'spin') assert.ok(Math.abs(yaw - 360) < 14 && lowest > .68)
    if (name === 'offaxis') assert.ok(lowest < -.52 && full.spin > 160 && full.flip > 300 && full.switch)
    if (name === 'switch') assert.ok(spec.drop.switch && !full.switch && Math.abs(yaw - 180) < 13)
  })
}

test('same six-metre ledge: matched landing versus flat on hardpack and powder', t => {
  for (const surface of ['groom', 'ice', 'powder'] as const) for (const pitch of [35, 0]) {
    const platform = cliffRange(6, pitch, surface)
    const sim = new Simulation(platform, { x: 0, z: -3, speed: 12 })
    const u = neutral()
    let impact = -1, actual = 0, loose = false, recovered = -1
    for (let i = 0; i < HZ * 4; i++) {
      const s = sim.step(u)
      if (s.impactTick === s.tick && impact < 0) {
        impact = s.tick
        actual = Math.acos(s.normal.y) / DEG
        t.diagnostic(JSON.stringify({ surface, pitch, actual, efh: s.efh, landing: s.landing }))
        assert.ok(Math.abs(actual - pitch) < .5)
        assert.ok(pitch ? s.efh < .65 : Math.abs(s.efh - 6) < .22)
        assert.equal(s.landing, pitch ? 'clean' : surface === 'powder' ? 'heavy' : 'crash')
      }
      if (s.loose.length === 2) loose = true
      if (loose && s.mode === 'snow' && recovered < 0) recovered = s.tick
    }
    assert.ok(impact > 0)
    if (pitch === 0 && surface !== 'powder') assert.ok(loose && recovered > impact && recovered - impact <= 2 * HZ)
    assert.equal(sim.s.mode, 'snow')
  }
})

test('timing the legs can rescue a borderline flat drop, not a much harder impact', () => {
  assert.equal(timedDrop(1, 'still').landing, 'clean')
  assert.equal(timedDrop(2.5, 'still').landing, 'heavy')
  assert.equal(timedDrop(2.95, 'still').landing, 'crash')
  assert.equal(timedDrop(2.95, 'extend').landing, 'crash')
  assert.equal(timedDrop(2.95, 'absorb').landing, 'heavy')
  assert.equal(timedDrop(3.5, 'absorb').landing, 'crash')
})

test('the keyboard envelopes alone permit a flip and a full spin', () => {
  const q = line('jump')
  for (const id of ['keys-back', 'keys-spin']) {
    const sim = new Simulation(q.terrain, q.drop), u = neutral(), input = keys(id)
    let yaw = 0, prior = 0, low = 1
    for (let i = 0; i < HZ * 5; i++) {
      const s = sim.step(input(sim.s, sim.config, u))
      const h = heading(s.frame.f)
      yaw += wrap(h - prior) / DEG; prior = h
      low = Math.min(low, s.frame.u.y)
    }
    assert.equal(sim.s.landing, 'clean')
    if (id === 'keys-back') assert.ok(low < -.94 && sim.s.rotations.x / DEG < -280)
    else assert.ok(low > .4 && yaw > 320 && yaw < 400)
  }
})

test('reflex trim is bounded; opening can rescue 20–30 degrees but cannot create momentum', () => {
  const result = measureThrow({ ...throws.backflip, hips: -.785, shoulders: -.785 })
  assert.ok(result.raw >= 20 && result.raw <= 30 && result.trimmed < 10)
  assert.equal(result.landing, 'clean')
  const run = new Simulation(slope(0), { x: 0, z: 0, speed: 14, above: 4.8 })
  const u = { ...neutral(), pitch: 1, twist: 1, flex: 1, right: 1 }
  for (let i = 0; i < 190; i++) run.step(u)
  assert.equal(length(run.s.momentum), 0)
  assert.equal(run.s.rigid.u.y, 1)
})

test('rate of extension determines pop from the same crouch on featureless snow', () => {
  function flight(release: number) {
    const sim = new Simulation(slope(10), { x: 0, z: 0, speed: 12 })
    const u = neutral()
    let height = 0
    for (let i = 0; i < HZ * 3; i++) {
      u.flex = Math.min(1, Math.max(0, 1 - (i - HZ) / release))
      const s = sim.step(u)
      if (i > HZ) height = Math.max(height, s.height)
    }
    return { height, time: sim.s.lastAir }
  }
  const quick = flight(16), patient = flight(140)
  assert.ok(quick.time > .15 && patient.time === 0 && quick.height > patient.height + .11)
})

test('holding rewind through a crash restores the pre-lip state and permits a different outcome', () => {
  const spec = line('spin-short'), good = line('spin')
  const run = new Session(spec.terrain, spec.drop), u = neutral()
  const tick = () => run.advance(spec.steer(run.state, run.sim.config, u))
  for (let i = 0; i < 1100; i++) tick()
  assert.equal(run.state.mode, 'crash')
  while (run.state.p.z > -17) run.advance(u, true)
  assert.equal(run.state.falls, 0)
  while (run.state.tick < 1100) run.advance(good.steer(run.state, run.sim.config, u))
  assert.equal(run.state.landing, 'clean')
  const outcome = structuredClone(run.state)
  run.replay()
  while (!run.ended) run.advance(u)
  assert.deepEqual(run.state, outcome)
})

test('follow boom stays out of the transition and preserves its horizon through a flip', () => {
  const t = takeoffRange(1949), config = defaults(), camera = new Camera()
  measureThrow(throws.backflip, .86, s => {
    camera.step(s, config, t)
    const view = camera.view(s, config, t, s.p, 16 / 9)
    assert.ok(view.eye.y >= t.height(view.eye.x, view.eye.z) + .21)
    if (s.mode === 'air') assert.ok(view.u.y > .6)
    const d = sub(s.p, view.eye)
    assert.ok(dot(d, view.f) > 2 && Math.abs(dot(d, view.u)) < 1.8)
  })
})
