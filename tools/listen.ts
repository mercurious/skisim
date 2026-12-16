import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { HZ, type Surface } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { TAU } from '../src/math.ts'
import { cue, type Cue } from '../src/sound.ts'
import { Simulation } from '../src/sim.ts'
import { slope } from '../src/terrain.ts'
import { db, rate, soundtrack, wave } from './mixer.ts'
import { fps, shots } from './shots.ts'

// Welch-style estimate. Hann windows, 50% overlap, power summed over the
// positive spectrum, DC excluded. No browser analyser or microphone required.
function spectral(l: Float32Array, r: Float32Array) {
  const size = 2048, real = new Float64Array(size), imag = new Float64Array(size), sum = new Float64Array(size / 2)
  const window = Float64Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(i * TAU / (size - 1)))
  for (const samples of [l, r]) for (let at = 0; at + size <= samples.length; at += size / 2) {
    for (let i = 0, j = 0; i < size; i++) {
      real[j] = samples[at + i] * window[i]; imag[j] = 0
      let bit = size >> 1
      while (j & bit) { j ^= bit; bit >>= 1 }
      j |= bit
    }
    for (let width = 2; width <= size; width *= 2) {
      const a = Math.cos(-TAU / width), b = Math.sin(-TAU / width)
      for (let i = 0; i < size; i += width) {
        let c = 1, s = 0
        for (let j = i; j < i + width / 2; j++) {
          const k = j + width / 2
          const re = c * real[k] - s * imag[k], im = c * imag[k] + s * real[k]
          real[k] = real[j] - re; imag[k] = imag[j] - im
          real[j] += re; imag[j] += im
          const next = a * c - b * s; s = b * c + a * s; c = next
        }
      }
    }
    for (let i = 1; i < size / 2; i++) sum[i] += real[i] ** 2 + imag[i] ** 2
  }
  let mass = 0, weighted = 0, bass = 0, treble = 0
  for (let i = 1; i < size / 2; i++) {
    const hz = rate * i / size
    mass += sum[i]; weighted += hz * sum[i]
    if (hz < 450) bass += sum[i]
    if (hz > 5000) treble += sum[i]
  }
  return { centroidHz: weighted / mass, below450: bass / mass, above5000: treble / mass }
}
function correlation(pairs: [number, number][]) {
  let x = 0, y = 0, xy = 0, xx = 0, yy = 0
  for (const [a, b] of pairs) { x += a; y += b; xy += a * b; xx += a * a; yy += b * b }
  const n = pairs.length
  return (n * xy - x * y) / Math.sqrt((n * xx - x * x) * (n * yy - y * y))
}
interface Frame { cue: Cue, mode: string, surface: Surface, g: number, efh: number }
const evidence = 'evidence/audio'
const summary = [], landings: [number, number][] = [], hissing: [number, number][] = [], wind: [number, number][] = []
const triggers = []
let all = 0, clipped = 0, dropouts = 0, highest = 0, boundaryPower = 0, insidePower = 0, boundaries = 0, largeSteps = 0
for (const shot of shots) {
  const data = JSON.parse(gunzipSync(await readFile(`evidence/telemetry/${shot.id}.json.gz`)).toString())
  const frames: Frame[] = data.rows
  const audio = soundtrack(frames.map(row => row.cue), fps)
  const bytes = wave(audio)
  // The presented file must be the same rendering that produced the levels.
  assert.ok(bytes.equals(await readFile(`${evidence}/${shot.id}.wav`)), `Stale audio: ${shot.id}`)
  let maximum = 0, energy = 0
  const stride = rate / fps
  for (let i = 0; i < audio.trace.length; i++) {
    const t = audio.trace[i], f = frames[i], p = frames[i - 1]
    maximum = Math.max(maximum, t.peak); energy += t.power
    if (t.power < 1e-10) dropouts++
    if (f.mode === 'snow' && f.surface === 'groom' && f.g > .12 && f.cue.slip < .4 && f.cue.speed > 6 && i > 3) {
      hissing.push([Math.sqrt(f.g), Math.sqrt(t.ski / f.cue.speed) / (1 + f.cue.edge * .18)])
    }
    if (i > 3) wind.push([(f.cue.speed / 28) ** 2.14 * (1 - .22 * f.cue.flex), Math.sqrt(t.wind)])
    if (p?.mode === 'snow' && f.mode === 'air' && frames[i + 1]?.mode === 'air') {
      const before = audio.trace.slice(Math.max(0, i - 8), i).reduce((x, t) => Math.max(t.ski, x), 0)
      const after = audio.trace[i + 1].ski
      const changeDbAfterOneFrame = db(after / Math.max(1e-14, before))
      assert.ok(changeDbAfterOneFrame < -60, `${shot.id}: late contact release`)
      triggers.push({ id: shot.id, event: 'liftoff', tick: f.cue.tick, frame: i, changeDbAfterOneFrame })
    }
    if (p?.mode === 'air' && f.mode !== 'air') {
      const lag = (f.cue.tick - f.cue.impact) * 1000 / HZ
      triggers.push({ id: shot.id, event: 'touchdown', tick: f.cue.impact, frame: i, lagMs: lag, efh: f.efh, impulseDb: db(t.hit) })
      landings.push([Math.sqrt(f.efh), Math.sqrt(t.hit)])
      assert.ok(lag >= 0 && lag < 1000 / fps && t.hit > 1e-6)
    }
  }
  for (const channel of [audio.l, audio.r]) {
    for (let i = 1; i < channel.length; i++) {
      const delta = Math.abs(channel[i] - channel[i - 1])
      if (Math.abs(channel[i]) >= 1) clipped++
      if (i % stride === 0) { boundaryPower += delta * delta; boundaries++ }
      else insidePower += delta * delta
      if (delta > .95) largeSteps++
      all++
    }
  }
  highest = Math.max(highest, maximum)
  summary.push({ id: shot.id, seconds: frames.length / fps, peakDbFS: db(maximum ** 2), rmsDbFS: db(energy / frames.length), ...spectral(audio.l, audio.r) })
}
const comparison = [], signals: Cue[] = []
for (const name of ['groom', 'ice', 'powder'] as const) {
  const sim = new Simulation(slope(5, name), { x: 0, z: 0, speed: 16 })
  const c = sim.config
  c.sound.wind = 0
  const u = neutral(), strip = []
  for (let i = 0; i < 3 * fps; i++) {
    for (let k = 0; k < HZ / fps; k++) sim.step(u)
    strip.push(cue(sim.s, c))
  }
  signals.push(...strip)
  const { l, r, trace } = soundtrack(strip, fps)
  comparison.push({ surface: name, rmsDbFS: db(trace.reduce((sum, t) => sum + t.power, 0) / trace.length), ...spectral(l, r) })
}
const texture = soundtrack(signals, fps)
await writeFile(`${evidence}/materials.wav`, wave(texture, [0, 3 * rate, 6 * rate, 9 * rate]))
const results = { rate, fps, comparison, events: triggers, clips: summary, channelDeltas: all, peakDbFS: db(highest ** 2),
  clipped, dropouts, largeSteps, frameBoundaryDeltaRatio: Math.sqrt((boundaryPower / boundaries) / (insidePower / (all - boundaries))),
  hissLoad: correlation(hissing), windSpeedCurve: correlation(wind), thumpNormalSpeed: correlation(landings) }
await writeFile(`${evidence}/measurements.json`, JSON.stringify(results, null, 2) + '\n')
console.table(comparison)
console.table(triggers)
console.log({ ...results, clips: summary.length, comparison: comparison.length, events: triggers.length })
assert.ok(!clipped && !dropouts && results.hissLoad > .6 && results.windSpeedCurve > .85 && results.thumpNormalSpeed > .94)
assert.ok(triggers.some(t => t.event === 'liftoff'))
