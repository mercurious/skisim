import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { shots, fps, width, height } from './shots.ts'
import { soundtrack, rate, wave, db } from './mixer.ts'

function mux(video, audio, path, frames) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-r', `${fps}`, '-f', 'h264', '-i', video,
    '-i', audio, '-c:v', 'copy', '-bsf:v', 'h264_metadata=video_full_range_flag=1:colour_primaries=1:transfer_characteristics=13:matrix_coefficients=6',
    '-color_range', 'pc', '-colorspace', 'smpte170m', '-color_trc', 'iec61966-2-1', '-color_primaries', 'bt709',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart+write_colr', path], { stdio: 'inherit' })
  const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path], { encoding: 'utf8' }))
  const [v, a] = streams
  if (v.width !== width || v.height !== height || Number(v.nb_frames) !== frames || Math.abs(a.duration - frames / fps) > .025) {
    throw new Error(`Bad mux in ${path}: ${v.nb_frames} frames, ${a.duration} s audio, wanted ${frames} frames`)
  }
}
const ids = process.argv.slice(2)
const selected = ids.length ? shots.filter(shot => ids.includes(shot.id.slice(0, 2))) : shots
await mkdir('evidence/clips', { recursive: true }); await mkdir('evidence/audio', { recursive: true })
const reelLength = shots.reduce((n, shot) => n + (shot.use?.[1] ?? 0), 0)
const reel = { l: new Float32Array(rate * reelLength), r: new Float32Array(rate * reelLength) }
const cuts = [0], sources = [], edit = []
let head = 0
for (const shot of selected) {
  const info = JSON.parse(gunzipSync(await readFile(`evidence/telemetry/${shot.id}.json.gz`)))
  const raw = `.cache/frames/${shot.id}.h264`, soundtrackPath = `evidence/audio/${shot.id}.wav`
  const audio = soundtrack(info.rows.map(row => row.cue), fps)
  await writeFile(soundtrackPath, wave(audio))
  mux(raw, soundtrackPath, `evidence/clips/${shot.id}.mp4`, info.rows.length)
  const peak = Math.max(...audio.trace.map(frame => frame.peak))
  console.log(`${shot.id} · ${info.rows.length} frames · peak ${db(peak ** 2).toFixed(1)} dBFS`)
  if (!shot.use || ids.length) continue
  const [start, duration] = shot.use
  const from = start * fps, to = (start + duration) * fps
  const packets = info.packets
  if (!packets[from].key) throw new Error(`Cut does not begin with a keyframe: ${shot.id}`)
  const offset = packets.slice(0, from).reduce((n, p) => n + p.bytes, 0)
  const bytes = packets.slice(from, to).reduce((n, p) => n + p.bytes, 0)
  sources.push((await readFile(raw)).subarray(offset, offset + bytes))
  for (const side of ['l', 'r']) reel[side].set(audio[side].subarray(start * rate, (start + duration) * rate), head * rate)
  edit.push({ time: head, duration, clip: shot.id, in: start, recording: shot.run, firstTick: info.rows[from].cue.tick, view: shot.view })
  head += duration; cuts.push(head * rate)
}
if (!ids.length) {
  await writeFile('.cache/frames/showreel.h264', Buffer.concat(sources))
  await writeFile('.cache/frames/showreel.wav', wave(reel, cuts))
  mux('.cache/frames/showreel.h264', '.cache/frames/showreel.wav', 'evidence/showreel.mp4', head * fps)
  await writeFile('evidence/edit.json', JSON.stringify({ width, height, fps, seconds: head, rate, edit }, null, 2) + '\n')
  console.log(`showreel · ${head} s · ${width}×${height} at ${fps} fps · ${head * rate} stereo samples`)
}
