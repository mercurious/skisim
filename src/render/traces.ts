import { HZ, type Settings } from '../config.ts';
import { add, clamp, cross, hash, mad, mul, unit, v, type Vec } from '../math.ts';
import { footFrame } from '../pose.ts';
import type { State } from '../sim.ts';
import type { Terrain } from '../terrain.ts';
import type { View } from '../camera.ts';
import { type Mesh, paint } from './mesh.ts';

interface Mark { tick: number, p: Vec, side: Vec, w: number, color: Vec, n: Vec }
interface Chip { tick: number, p: Vec, vel: Vec, life: number, size: number, color: Vec, cloud: boolean }
const shadow = paint(0xbdccda), deep = paint(0xa3bdd7), rim = paint(0xfff9ee), mist = paint(0xfffaff)
const water = paint(0xc1daed), spark = paint(0xffb222), rock = paint(0x7d6749)
const step = 3
export class Traces {
  private marks: Mark[] = []
  private chips: Chip[] = []
  private stamp = -1
  reset() { this.marks.length = this.chips.length = 0; this.stamp = -1 }
  step(s: State, c: Settings, t: Terrain) {
    if (s.tick < this.stamp) {
      while (this.marks.length && this.marks.at(-1)!.tick > s.tick) this.marks.pop()
      while (this.chips.length && this.chips.at(-1)!.tick > s.tick) this.chips.pop()
      this.stamp = s.tick
      return
    }
    if (s.tick === this.stamp) return
    this.stamp = s.tick
    if (s.tick % step || s.speed < .65 || s.mode !== 'snow' || s.pressure < .018) return
    const power = Math.abs(s.slip) * Math.min(1.5, s.load) + .53 * s.thump + s.chatter * .26
    const powder = s.snow === 'powder', wet = s.snow === 'slush' || s.snow === 'corn'
    const dry = s.snow === 'rock' || s.snow === 'dirt' || s.snow === 'scree' || s.snow === 'grass' || s.snow === 'asphalt'
    const plume = clamp(.25 * power + (powder ? .49 : 0) + .33 * s.thump)
    const right = unit(cross(s.normal, s.course))
    for (const side of [-1, 1]) {
      const { foot, frame } = footFrame(s, c, t, side)
      const patch = s.wheelie ? mad(foot, frame.f, s.wheelie * c.ski.length * c.ski.pressPoint) : foot
      const load = side < 0 ? s.leftLoad : s.rightLoad
      const trail = mad(patch, s.frame.r, .042 * Math.sign(s.edge) * (s.switch ? -1 : 1))
      const w = (powder ? .097 : .019) + .32 * Math.abs(Math.sin(s.attack + s.butter)) + .09 * clamp(s.thump)
      const track = { p: trail, side: right, w, tick: s.tick, color: powder ? deep : shadow, n: s.normal }
      trail.y = t.height(trail.x, trail.z) + .013
      if (!dry && s.snow !== 'wood' && s.snow !== 'metal') this.marks.push(track)
      if (s.snow === 'wood' || s.snow === 'metal') continue
      const intensity = s.snow === 'rock' ? Math.max(plume, .32) : plume
      const amount = intensity * (powder ? 10 : 4.8) * c.view.spray * clamp(load, 0, 1.65) * clamp(s.speed / 8)
      if (powder) {
        // The leading shovel carries a sheet of loose snow with it. In a
        // loaded bank a small part of the sheet rises past the shoulder
        // before drag leaves the rest of the plume behind the skier.
        const wash = amount * c.view.powderWash * clamp(s.sink * 6) * (.37 * Math.abs(s.lean) + .16 * s.thump)
        const a = hash(65, s.tick, side), b = hash(72, s.tick, side)
        if (a < wash) {
          const p = mad(patch, s.course, c.ski.length * .38)
          const spray = (.36 * side - 1.6 * Math.sign(s.lateral)) * b
          const vel = mad(mad(mul(s.vel, .91 + .22 * b), right, spray), s.normal, 3.6 + 4.6 * a + s.thump)
          this.chips.push({ tick: s.tick, p, vel, life: .56 + .28 * a, size: .062 + .12 * b, color: mist, cloud: true })
        }
      }
      for (let j = 0; j < amount; j++) {
        const a = hash(j, s.tick, side), b = hash(j + 16, s.tick, side), f = hash(j + 39, s.tick, side)
        if (a + j > amount) break
        const dir = (.3 * side - .78 * Math.sign(s.lateral)) * (1 + b * 5) * (.21 + plume)
        const p = mad(patch, s.course, -.15 - .6 * b)
        const throwSpeed = (.4 + a * (powder ? 6.4 : 4.5)) * (.41 + intensity) + s.thump
        const vel = mad(mad(mul(s.vel, .19 + .61 * b), right, dir), s.normal, throwSpeed)
        const cloud = !dry && !wet && (powder ? f > .24 : f > .73)
        this.chips.push({ tick: s.tick, p, vel, life: (cloud ? .92 : .38) * (.56 + a),
          size: cloud ? (.044 + .19 * a) * (powder ? 2 : 1) : .009 + f * .026,
          color: s.snow === 'rock' ? spark : dry ? rock : wet ? water : mist, cloud })
      }
    }
    if (this.chips.length > 5600) this.chips.splice(0, 1600)
    if (this.marks.length > 96000) this.marks.splice(0, 12000)
  }
  tracks(m: Mesh, s: State) {
    const marks = this.marks
    const start = Math.max(0, marks.length - 2900)
    for (let j = start; j < marks.length; j++) {
      const a = marks[j], k = m.count
      if (a.tick > s.tick) break
      for (const sign of [-1, 1]) {
        m.vertex(mad(a.p, a.side, a.w * sign), a.n, a.color, -6)
        m.vertex(mad(a.p, a.side, a.w * sign * 1.49), a.n, rim, -6)
      }
      if (j < start + 2 || a.tick - marks[j - 2].tick > step) continue
      m.quad(k - 8, k - 6, k + 2, k)
      m.quad(k - 7, k - 8, k, k + 1)
      m.quad(k - 6, k - 5, k + 3, k + 2)
    }
  }
  spray(m: Mesh, s: State, view: View, g: number) {
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const a = this.chips[i]
      const time = (s.tick - a.tick) / HZ
      if (time > 1.6) break
      if (time > a.life) continue
      const age = time / a.life
      const p = mad(a.p, a.vel, time * (a.cloud ? 1 - .45 * age : 1))
      p.y -= .5 * g * time * time * (a.cloud ? .59 : 1)
      const radius = a.size * (a.cloud ? .5 + age * 2.6 : 1)
      const alpha = (1 - age) * (a.cloud ? .46 : .83)
      const start = m.count
      for (const y of [-1, 1]) for (const x of [-1, 1]) {
        m.vertex(add(mad(p, view.r, x * radius), mul(view.u, y * radius)), v(x, y, alpha), a.color, a.cloud ? -7 : -8)
      }
      m.quad(start, start + 1, start + 3, start + 2)
    }
  }
}
