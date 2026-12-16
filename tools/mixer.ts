import { Synth, levels, type Cue } from '../src/sound.ts'

export const rate = 48000
export interface Stereo { l: Float32Array, r: Float32Array }
export const db = (power: number) => 10 * Math.log10(Math.max(1e-14, power))
export function soundtrack(cues: Cue[], fps: number) {
  const synth = new Synth(rate), stride = rate / fps
  const n = cues.length * stride
  const l = new Float32Array(n), r = new Float32Array(n)
  const trace = []
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i], meter = levels()
    synth.render(c, l, r, i * stride, (i + 1) * stride, meter)
    trace.push({ ski: meter.ski / stride, wind: meter.wind / stride, hit: meter.impact / stride,
      pass: meter.pass / stride, power: meter.power / stride, peak: meter.peak })
  }
  return { l, r, trace }
}
export function wave(audio: Stereo, fades: number[] = [0, audio.l.length]) {
  const n = audio.l.length, data = Buffer.alloc(44 + n * 4)
  data.write('RIFF'); data.writeUInt32LE(36 + 4 * n, 4); data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22)
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 4, 28)
  data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(4 * n, 40)
  let boundary = 1
  for (let i = 0; i < n; i++) {
    if (i >= fades[boundary]) boundary++
    const edge = Math.min(i - fades[boundary - 1], fades[boundary] - i - 1)
    const gain = Math.min(1, Math.max(0, edge / 480)) * 32767
    data.writeInt16LE(Math.round(audio.l[i] * gain), 44 + i * 4)
    data.writeInt16LE(Math.round(audio.r[i] * gain), 46 + i * 4)
  }
  return data
}
