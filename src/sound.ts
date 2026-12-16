import { materials, type Settings } from './config.ts'
import { clamp, dot, random, sub, TAU } from './math.ts'
import type { View } from './camera.ts'
import { Resonator } from './score.ts'
import type { State } from './sim.ts'

export interface Cue {
  speed: number, surface: number, left: number, right: number, slip: number, chat: number, edge: number,
  air: boolean, impact: number, contact: number, wind: number, master: number, pan: number,
  near: number, side: number, flex: number, thump: number, pass: number, tick: number
  score: number, balance: number, spread: number, windRise: number, windReference: number
  low: number, high: number, gain: number, chatter: number, rush: number, frequency: number, ring: number
}
export function cue(s: State, c: Settings, near = 0, side = 0, view?: View): Cue {
  const { skis, wind, master, thump, pass, score, windRise, windReference } = c.sound
  const { low, high, gain, chatter, rush, frequency, ring } = c[s.snow]
  const pan = view ? clamp(dot(sub(s.p, view.eye), view.r) * .54, -.78, .78) : 0
  const spread = c.sound.spread * (view ? dot(view.r, s.frame.r) : 1)
  return { speed: s.speed, surface: materials.indexOf(s.snow), left: s.leftLoad, right: s.rightLoad,
    slip: Math.abs(s.slip), chat: s.chatter, edge: Math.abs(s.edge), air: s.mode === 'air',
    impact: s.impactTick, contact: skis, wind, master, pan, near, side, flex: s.flex,
    thump: Math.sqrt(s.efh) * thump, pass, tick: s.tick, score, balance: s.lean, spread, windRise, windReference,
    low, high, gain, chatter, rush, frequency, ring }
}
const clampAudio = (a: number) => a / Math.sqrt(1 + a * a)

// Band-limited stochastic exciters, including independent grooves and wind at both ears.
// Runs unchanged in an AudioWorklet and in the offline recorder.
class Channel {
  noise: () => number
  low = 0; high = 0; grain = 0; rumble = 0; gust = 0; cloth = 0; gustLow = 0
  detail = 0; load = 0; howl = 0; pass = 0; sand = 0
  mode = 0; band = 0
  constructor(seed: number) { this.noise = random(seed) }
}
export interface Levels { ski: number, wind: number, impact: number, pass: number, peak: number, power: number }
export function levels(): Levels { return { ski: 0, wind: 0, impact: 0, pass: 0, peak: 0, power: 0 } }
export class Synth {
  private left = new Channel(12380)
  private right = new Channel(8023)
  private score?: Resonator
  private tick = -1
  private wave = 0
  private envelope = 0
  private slap = 0
  private phase = 0
  private tremolo = 0
  private air = 0
  private master = 0
  private gain = 0
  private f1 = 0
  private f2 = 0
  private snow = 0
  private rasp = 0
  private filter = 0
  private resonance = 0
  private rate: number
  private follow: number
  private fast: number
  private rush: number
  private body: number
  private gust: number
  private decay: number
  private sharp: number
  constructor(rate = 48000) {
    this.rate = rate
    const pole = (hz: number) => 1 - Math.exp(-TAU * hz / rate)
    this.follow = pole(17); this.fast = pole(164); this.rush = pole(565)
    this.body = pole(175); this.gust = pole(24)
    this.decay = Math.exp(-1 / (rate * .088)); this.sharp = Math.exp(-1 / (rate * .015))
  }
  private channel(a: Channel, load: number, pass: number, high: number, low: number) {
    const n = a.noise() * 2 - 1, m = a.noise() * 2 - 1
    a.load += (load - a.load) * (load === 0 ? this.fast : this.follow)
    a.high += (n - a.high) * high
    a.low += (a.high - a.low) * low
    a.grain += (n - a.grain) * this.rush
    a.rumble += (a.grain - a.rumble) * this.body
    a.sand += (m - a.sand) * this.gust
    // Each ski has a slightly different, noisy bending mode. Pressure
    // excites it rather than playing back a pitched scrape loop.
    const w = this.filter * (a === this.left ? .977 : 1.023)
    a.mode += w * a.band
    a.band += w * (n - a.mode - .127 * a.band)
    a.detail = a.load * ((a.high - a.low) * (1 + a.sand * 4.3) + this.snow * 3.1 * a.grain
      + .38 * a.rumble + this.resonance * a.band)
    a.gust += (m - a.gust) * this.rush
    a.gustLow += (a.gust - a.gustLow) * this.body
    a.cloth += (a.gustLow - a.cloth) * this.gust
    a.howl = (a.gustLow - .74 * a.cloth + .21 * a.gust) * (1 + 3 * a.cloth)
    a.pass += (pass - a.pass) * this.follow
    return a.pass * (a.grain + 1.55 * a.rumble)
  }
  render(c: Cue, left: Float32Array, right: Float32Array, start = 0, end = left.length, trace?: Levels) {
    const { low, high, gain, chatter, rush } = c
    const f1 = 1 - Math.exp(-TAU * low / this.rate), f2 = 1 - Math.exp(-TAU * high / this.rate)
    const filter = 2 * Math.sin(Math.PI * Math.min(.16, c.frequency * (.9 + .007 * c.speed) / this.rate))
    const friction = .12 * c.contact * Math.min(1.45, Math.sqrt(c.speed / 14)) * (1 + .115 * Math.min(5, c.slip) + c.edge * .18)
    const l = c.air ? 0 : friction * Math.sqrt(clamp(c.left, 0, 2.8)), r = c.air ? 0 : friction * Math.sqrt(clamp(c.right, 0, 2.8))
    const air = c.wind * (.012 + .59 * Math.min(2.8, (c.speed / c.windReference) ** c.windRise)) * (1 - .22 * c.flex)
    if (c.score > 0) this.score ??= new Resonator(this.rate)
    this.score?.follow(c)
    const close = .65 + .28 * c.spread, far = .65 - .28 * c.spread
    const pass = c.pass * c.near * .34 * Math.min(1.7, c.speed / 18)
    const dt = TAU / this.rate, a = this.left, b = this.right
    if (c.impact !== this.tick) {
      if (c.impact >= 0 && c.tick - c.impact < 24 && c.impact > this.tick) {
        const weight = Math.min(2.1, c.thump)
        this.envelope += .46 * weight
        this.slap += .34 * weight
        this.wave = 0
      }
      this.tick = c.impact
    }
    for (let i = start; i < end; i++) {
      this.master += (c.master - this.master) * this.follow
      this.air += (air - this.air) * this.follow
      this.gain += (gain - this.gain) * this.follow
      this.f1 += (f1 - this.f1) * this.follow; this.f2 += (f2 - this.f2) * this.follow
      this.snow += (rush - this.snow) * this.follow; this.rasp += (chatter + .41 * c.chat - this.rasp) * this.follow
      this.filter += (filter - this.filter) * this.follow
      this.resonance += (c.ring - this.resonance) * this.follow
      this.phase += dt * (27 + .39 * c.speed)
      this.tremolo = .68 * Math.sin(this.phase) + .32 * Math.sin(this.phase * 1.84)
      const gl = this.channel(a, l, pass * (1 - c.side * .82), this.f2, this.f1)
      const gr = this.channel(b, r, pass * (1 + c.side * .82), this.f2, this.f1)
      const modulation = this.gain * (1 + this.rasp * this.tremolo)
      const skiL = (a.detail * close + b.detail * far) * modulation * (1 - c.pan * .55)
      const skiR = (b.detail * close + a.detail * far) * modulation * (1 + c.pan * .55)
      const windL = (a.howl + .24 * b.howl) * this.air, windR = (b.howl + .24 * a.howl) * this.air
      this.wave += dt * (52 + 51 * this.slap)
      const hit = this.envelope * Math.sin(this.wave) + this.slap * (a.grain + b.grain)
      this.envelope *= this.decay; this.slap *= this.sharp
      this.score?.advance(c.score)
      const x = left[i] = clampAudio((skiL + windL + gl + hit + (this.score?.l ?? 0)) * this.master)
      const y = right[i] = clampAudio((skiR + windR + gr + hit + (this.score?.r ?? 0)) * this.master)
      if (trace) {
        trace.ski += .5 * (skiL * skiL + skiR * skiR)
        trace.wind += .5 * (windL * windL + windR * windR)
        trace.impact += hit * hit; trace.pass += .5 * (gl * gl + gr * gr)
        trace.peak = Math.max(trace.peak, Math.abs(x), Math.abs(y))
        trace.power += .5 * (x * x + y * y)
      }
    }
  }
}
