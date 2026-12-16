import { HZ, ranges, type Settings } from './config.ts'
import { axes } from './control.ts'
import { Tape, type Replay } from './session.ts'
import type { Drop } from './sim.ts'

export interface Recording { course: string, run: Replay }
const magic = 0x31494b53 // SKI1, little-endian
const encoding = new TextEncoder()
// A short versioned JSON preamble followed by the exact IEEE-754 controls.
// No state samples or poses: replay has to produce those from scratch.
export async function pack(course: string, run: Replay) {
  const { seed, drop, edits, tape } = run
  const header = encoding.encode(JSON.stringify({ course, seed, drop, edits, hz: HZ, axes }))
  const prefix = new Uint32Array([magic, header.byteLength])
  const pad = new Uint8Array((8 - header.byteLength % 8) % 8)
  const data = new Blob([prefix, header, pad, tape.data.subarray(0, tape.length * axes.length)])
  return new Response(data.stream().pipeThrough(new CompressionStream('gzip'))).blob()
}
function saneSettings(values: Settings) {
  if (!values || typeof values !== 'object') return false
  for (const name of Object.keys(ranges) as (keyof Settings)[]) {
    const group: Record<string, number> = values[name]
    if (!group || Object.keys(group).length !== Object.keys(ranges[name]).length) return false
    for (const [key, [, lo, hi]] of Object.entries(ranges[name])) {
      const value = group[key]
      if (!Number.isFinite(value) || value < lo || value > hi) return false
    }
  }
  return true
}
function saneDrop(drop: Drop) {
  if (!drop || !Number.isFinite(drop.x) || !Number.isFinite(drop.z) || Math.max(Math.abs(drop.x), Math.abs(drop.z)) > 1e6) return false
  if (drop.switch !== undefined && typeof drop.switch !== 'boolean') return false
  if (drop.yaw !== undefined && !Number.isFinite(drop.yaw)) return false
  if (drop.speed !== undefined && !(Number.isFinite(drop.speed) && drop.speed >= 0 && drop.speed < 300)) return false
  if (drop.above !== undefined && !(Number.isFinite(drop.above) && drop.above >= 0 && drop.above < 1e4)) return false
  const v = drop.velocity
  return v === undefined || (v && [v.x, v.y, v.z].every(n => Number.isFinite(n) && Math.abs(n) < 300))
}
export async function unpack(blob: Blob): Promise<Recording> {
  const bytes = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const [tag, size] = new Uint32Array(bytes, 0, 2)
  if (tag !== magic) throw new Error('Not a Fall Line recording')
  const { course, seed, drop, edits, hz, axes: keys } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, size)))
  if (hz !== HZ || keys.join() !== axes.join()) throw new Error('Incompatible sampling rate or controls')
  const values = new Float64Array(bytes, 8 + Math.ceil(size / 8) * 8)
  if (!values.length || values.length % axes.length || values.some(n => !Number.isFinite(n) || Math.abs(n) > 1)) {
    throw new Error('Damaged input stream')
  }
  if (typeof course !== 'string' || !Number.isFinite(seed) || !saneDrop(drop) ||
      !Array.isArray(edits) || edits[0]?.at !== 0 || !edits.every((e, i) => Number.isInteger(e.at)
        && e.at <= values.length / axes.length && (!i || e.at > edits[i - 1].at) && saneSettings(e.values))) {
    throw new Error('Missing or incompatible run settings')
  }
  const tape = new Tape(values)
  return { course, run: { seed, drop, edits, tape } }
}
