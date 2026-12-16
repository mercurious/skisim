import { DT, HZ, defaults, type Settings } from './config.ts'
import { axes, neutral, type Intent } from './control.ts'
import { Simulation, type Drop, type State } from './sim.ts'
import type { Terrain } from './terrain.ts'
import { historyTicks } from './snow.ts'

export class Clock {
  private fraction = 0
  advance(seconds: number, tick: () => void) {
    this.fraction += seconds * HZ
    const ticks = Math.floor(this.fraction + 1e-9)
    this.fraction -= ticks
    for (let i = 0; i < ticks; i++) tick()
    return this.fraction
  }
  reset() { this.fraction = 0 }
}

// Store the controls actually consumed, not key events or render-time samples.
export class Tape {
  data: Float64Array<ArrayBuffer>
  length: number
  constructor(data?: Float64Array<ArrayBuffer>) {
    this.data = data ?? new Float64Array(axes.length * HZ * 30)
    this.length = data ? data.length / axes.length : 0
  }
  write(u: Intent) {
    let i = this.length * axes.length
    if (i >= this.data.length) {
      const grown = new Float64Array(this.data.length * 2)
      grown.set(this.data)
      this.data = grown
    }
    for (const key of axes) this.data[i++] = u[key]
    this.length++
  }
  read(tick: number, out = neutral()) {
    let i = tick * axes.length
    for (const key of axes) out[key] = this.data[i++]
    return out
  }
}

export type Snapshot = { at: number, values: Settings }
export type Replay = { seed: number, drop: Drop, tape: Tape, edits: Snapshot[] }
export class Session {
  sim: Simulation
  run: Replay
  private history: State[] = []
  readonly historyTicks = historyTicks
  private rewindRemainder = 0
  private replayIndex = 0
  private playhead = neutral()
  private playback = false
  onRestore?: () => void
  get replaying() { return this.playback }
  constructor(world: Terrain, drop: Drop, config = defaults()) {
    this.sim = new Simulation(world, drop, config)
    this.sim.snow.recording = true
    this.run = { seed: world.seed, drop, tape: new Tape(), edits: [{ at: 0, values: structuredClone(config) }] }
  }
  get state() { return this.sim.s }
  private initialize() {
    this.sim = new Simulation(this.sim.world, this.run.drop, this.sim.config)
    this.sim.snow.recording = true
    this.history.length = 0
    this.rewindRemainder = 0
  }
  edit() {
    // Editing the model is an explicit branch. Review-only lens and audio
    // overrides do not reach here until the player actually takes control.
    const edits = this.run.edits, at = this.state.tick
    this.playback = false
    this.run.tape.length = at
    while (edits.length && edits.at(-1)!.at >= at) edits.pop()
    edits.push({ at, values: structuredClone(this.sim.config) })
    this.replayIndex = edits.length - 1
    if (at === 0) this.initialize()
  }
  private restore(at: number, force = false) {
    const edits = this.run.edits, old = this.replayIndex
    while (this.replayIndex && edits[this.replayIndex].at > at) this.replayIndex--
    while (this.replayIndex + 1 < edits.length && edits[this.replayIndex + 1].at <= at) this.replayIndex++
    if (this.replayIndex === old && !force) return
    const values = edits[this.replayIndex].values
    for (const key of Object.keys(this.sim.config) as (keyof Settings)[]) Object.assign(this.sim.config[key], values[key])
    this.onRestore?.()
  }
  replay() {
    this.playback = true
    this.replayIndex = 0
    this.restore(0, true)
    this.initialize()
  }
  advance(input: Intent, rewind = false) {
    const { sim, run } = this
    const size = this.historyTicks
    const tick = sim.s.tick
    if (rewind) {
      this.rewindRemainder += sim.config.controls.rewind
      const steps = Math.floor(this.rewindRemainder)
      this.rewindRemainder -= steps
      for (let i = 0; i < steps && sim.s.tick; i++) {
        const slot = this.history[(sim.s.tick - 1) % size]
        if (!slot || slot.tick !== sim.s.tick - 1) break
        sim.s = { ...slot }
      }
      sim.snow.rewind(sim.s.tick)
      if (run.edits.length > 1) this.restore(sim.s.tick)
      return sim.s
    }
    if (this.replaying) {
      if (tick >= run.tape.length) return sim.s
      if (run.edits[this.replayIndex + 1]?.at === tick) this.restore(tick)
      input = run.tape.read(tick, this.playhead)
    } else {
      if (tick < run.tape.length) {
        run.tape.length = tick
        while (run.edits.at(-1)!.at > tick) run.edits.pop()
      }
      run.tape.write(input)
    }
    // Vector members are value objects; integration always replaces them.
    this.history[tick % size] = { ...sim.s }
    return sim.step(input)
  }
  get ended() { return this.replaying && this.state.tick >= this.run.tape.length }
  get elapsed() { return this.state.tick * DT }
}
