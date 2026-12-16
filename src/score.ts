import { HZ } from './config.ts'
import { clamp, TAU } from './math.ts'
import type { Cue } from './sound.ts'

// A small bank of damped, inharmonic modes. There is no sequencer: ski force
// crosses a threshold, the turn chooses an interval, the same event excites it.
const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22]
interface Mode { x: number, y: number, a: number, b: number, pan: number }
export class Resonator {
  private modes: Mode[] = []
  private next = 0
  private active = 0
  private direction = 0
  private last = -HZ
  private impact = -1
  private flying = false
  private rate: number
  private volume = 0
  l = 0; r = 0
  constructor(rate: number) {
    this.rate = rate
    for (let i = 0; i < 12; i++) this.modes.push({ x: 0, y: 0, a: 0, b: 0, pan: 0 })
  }
  private strike(hz: number, amplitude: number, pan: number, duration: number) {
    const m = this.modes[this.next]
    const q = TAU * hz / this.rate, decay = Math.exp(-1 / (this.rate * duration))
    m.a = Math.cos(q) * decay; m.b = Math.sin(q) * decay
    m.x = 0; m.y = amplitude; m.pan = pan
    this.next = (this.next + 1) % this.modes.length
    this.active = this.rate * 5
  }
  follow(c: Cue) {
    if (!c.score) return
    if (c.tick < this.last) { this.last = c.tick - HZ; this.direction = 0 }
    const turn = Math.sign(c.balance)
    if (turn !== this.direction && Math.abs(c.balance) > .39 && c.tick - this.last > .26 * HZ) {
      this.last = c.tick; this.direction = turn
      const note = (Math.floor(c.speed / 3) + c.surface * 2 + (turn > 0 ? 3 : 0)) % 7
      const hz = 110 * 2 ** (scale[note] / 12)
      const gain = .084 * clamp((c.left + c.right) * .74)
      this.strike(hz, gain, turn * .29, 1.06)
      this.strike(hz * 2.008, gain * .41, -turn * .41, .61)
      this.strike(hz * 3.014, gain * .26, turn * .6, .37)
    }
    if (c.air && !this.flying) {
      const note = scale[5 + (Math.round(c.speed) % 5)]
      this.strike(220 * 2 ** (note / 12), .028, .22, 1.44)
      this.strike(220.9 * 2 ** (note / 12), .021, -.22, 1.24)
    }
    if (c.impact !== this.impact && c.thump > .16) {
      this.strike(55, .115 * clamp(c.thump), 0, .93)
      this.strike(82.41, .061 * clamp(c.thump), -.16, .78)
    }
    this.impact = c.impact; this.flying = c.air
  }
  advance(volume: number) {
    this.volume += (volume - this.volume) * .0018
    this.l = this.r = 0
    if (this.active <= 0) return
    this.active--
    for (const m of this.modes) {
      const x = m.x * m.a + m.y * m.b
      m.y = m.y * m.a - m.x * m.b; m.x = x
      this.l += (1 - m.pan) * x
      this.r += (1 + m.pan) * x
    }
    this.l *= this.volume; this.r *= this.volume
  }
}
