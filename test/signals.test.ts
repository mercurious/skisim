import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, HZ, type Surface } from '../src/config.ts'
import { analog, neutral, shape } from '../src/control.ts'
import { vibration } from '../src/input.ts'
import { Simulation } from '../src/sim.ts'
import { slope } from '../src/terrain.ts'
import { Synth, cue, levels } from '../src/sound.ts'

const sim = new Simulation(slope(0), { x: 0, z: 0, speed: 17 })
const reference = cue(sim.s, sim.config)
function steady(name: Surface, load: number, speed: number) {
  const dsp = new Synth(), sum = levels()
  const c = { ...cue({ ...sim.s, snow: name }, sim.config), left: load, right: load, speed, wind: 0 }
  const l = new Float32Array(24000), r = new Float32Array(24000)
  dsp.render(c, l, r, 0, 24000, sum)
  let diff = 0, power = 0
  for (let i = 4000; i < l.length; i++) { power += l[i] ** 2; diff += (l[i] - l[i - 1]) ** 2 }
  return { rms: Math.sqrt(sum.ski / l.length), brightness: diff / power, peak: sum.peak }
}
test('noise exciter follows load and distinguishes groom, powder and ice', t => {
  const quiet = steady('groom', .2, 14), heavy = steady('groom', 1, 14)
  const powder = steady('powder', 1, 14), ice = steady('ice', 1, 14)
  t.diagnostic(JSON.stringify({ quiet, heavy, powder, ice }))
  assert.ok(heavy.rms > 1.9 * quiet.rms && ice.rms > heavy.rms && heavy.rms > powder.rms)
  assert.ok(powder.brightness < .5 * heavy.brightness && heavy.brightness < ice.brightness)
  assert.ok(ice.peak < 1)
})
test('takeoff mutes contact in one frame, wind stays, and impact scales with equivalent fall height', t => {
  const dsp = new Synth(), l = new Float32Array(800), r = new Float32Array(800)
  const measure = (c: typeof reference) => {
    const a = levels()
    for (let i = 0; i < 4; i++) dsp.render(c, l, r)
    dsp.render(c, l, r, 0, 800, a)
    return a
  }
  const ground = measure(reference), muted = levels()
  const air = { ...reference, air: true }
  dsp.render(air, l, r)
  dsp.render(air, l, r, 0, 800, muted)
  const wind = measure({ ...air, speed: 30 })
  const hit = (thump: number) => {
    const a = levels()
    new Synth().render({ ...reference, thump, tick: 120, impact: 120 }, l, r, 0, 800, a)
    return a
  }
  const light = hit(.58), hard = hit(1.54)
  t.diagnostic(JSON.stringify({ ground, muted, wind, light, hard }))
  assert.ok(muted.ski < ground.ski * .00001 && muted.wind > 0 && wind.wind > 4 * ground.wind)
  assert.ok(hard.impact > 4 * light.impact && hard.peak < 1)
})
test('generative modes need both opt-in and a physical excitation; no sound at rest with wind down', () => {
  const l = new Float32Array(12000), r = new Float32Array(l.length)
  const silent = { ...reference, wind: 0, contact: 0, speed: 0, windRise: 1.4 }
  const dsp = new Synth()
  dsp.render(silent, l, r)
  assert.ok(l.every(x => x === 0))
  dsp.render({ ...silent, score: .8 }, l, r)
  assert.ok(l.every(x => x === 0))
  dsp.render({ ...silent, score: .8, tick: 170, speed: 14, balance: .6 }, l, r)
  assert.ok(l.some(x => Math.abs(x) > .01) && l.every(x => Math.abs(x) < 1))
  assert.ok(l.some((x, i) => Math.abs(x - r[i]) > .002))
})

test('tap, held input and reversal stay graded; vibration warns of low grip', () => {
  const cfg = defaults(), target = { ...neutral(), edge: 1, flex: 1 }, keys = neutral()
  for (let i = 0; i < HZ / 12; i++) shape(keys, target, cfg.controls)
  assert.ok(keys.edge > .15 && keys.edge < .35 && keys.flex > keys.edge)
  for (let i = 0; i < HZ; i++) shape(keys, target, cfg.controls)
  assert.equal(keys.edge, 1)
  target.edge = -1; target.flex = 0
  for (let i = 0; i < HZ / 10; i++) shape(keys, target, cfg.controls)
  assert.ok(keys.edge > 0 && keys.edge < .7 && keys.flex === 0)
  assert.equal(analog(.033, cfg.controls), 0)
  assert.ok(analog(.7, cfg.controls) > analog(.6, cfg.controls))
  const half = analog(.5, cfg.controls)
  cfg.controls.stickCurve = 1
  assert.ok(analog(.5, cfg.controls) < half)
  assert.equal(analog(-1, cfg.controls), -1)
  const slip = vibration({ ...sim.s, chatter: .75 }, cfg), hard = vibration({ ...sim.s, thump: 1.7 }, cfg)
  assert.ok(slip.weakMagnitude > hard.weakMagnitude && slip.strongMagnitude < hard.strongMagnitude)
  cfg.haptics.warning = 0
  const quiet = vibration({ ...sim.s, chatter: .75 }, cfg)
  assert.ok(quiet.weakMagnitude < slip.weakMagnitude)
  assert.equal(quiet.strongMagnitude, slip.strongMagnitude)
})
