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
  replaying = false
  constructor(world: Terrain, drop: Drop, config = defaults()) {
    this.sim = new Simulation(world, drop, config)
    this.sim.snow.recording = true
    this.run = { seed: world.seed, drop, tape: new Tape(), edits: [{ at: 0, values: structuredClone(config) }] }
  }
  get state() { return this.sim.s }
  edit() {
    if (this.replaying) return
    const edits = this.run.edits, at = this.state.tick
    while (edits.length && edits.at(-1)!.at >= at) edits.pop()
    edits.push({ at, values: structuredClone(this.sim.config) })
  }
  private restore(at: number) {
    const edits = this.run.edits
    while (this.replayIndex + 1 < edits.length && edits[this.replayIndex + 1].at <= at) this.replayIndex++
    Object.assign(this.sim.config, structuredClone(edits[this.replayIndex].values))
  }
  replay() {
    this.replaying = true
    this.replayIndex = 0
    this.restore(0)
    this.sim = new Simulation(this.sim.world, this.run.drop, this.sim.config)
    this.sim.snow.recording = true
    this.history.length = 0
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
      if (run.edits.length > 1) {
        this.replayIndex = 0
        this.restore(sim.s.tick)
      }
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
