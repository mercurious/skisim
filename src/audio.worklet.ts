import { Synth, type Cue } from './sound.ts'

declare const sampleRate: number
declare class AudioWorkletProcessor { port: MessagePort }
declare function registerProcessor(name: string, scope: typeof AudioWorkletProcessor): void
class SnowSound extends AudioWorkletProcessor {
  private synth = new Synth(sampleRate)
  private current?: Cue
  constructor() {
    super()
    this.port.onmessage = ({ data }: MessageEvent<Cue>) => { this.current = data }
  }
  process(_: Float32Array[][], outputs: Float32Array[][]) {
    if (this.current) this.synth.render(this.current, outputs[0][0], outputs[0][1])
    return true
  }
}
registerProcessor('snow-sound', SnowSound)
