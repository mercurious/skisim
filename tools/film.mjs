import { mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { withPage } from './browser.mjs'
import { load } from './replay.mjs'
import { shots, width, height, fps } from './shots.ts'

const [mode = 'local', ...ids] = process.argv.slice(2)
const selected = ids.length ? shots.filter(shot => ids.includes(shot.id.slice(0, 2))) : shots
if (!selected.length) throw new Error('Select shot numbers with two digits, e.g. 03 08')
await mkdir('.cache/frames', { recursive: true })
await mkdir('evidence/telemetry', { recursive: true })
await withPage(mode, async (page, open) => {
  await open()
  for (const shot of selected) {
    const info = await load(page, shot.run, shot.view)
    const result = await page.evaluate(async ({ shot, fps, width, height }) => {
      const a = window.instrument, frames = Math.round(shot.seconds * fps)
      a.step(Math.round(shot.from * a.info.hz))
      const packets = [], rows = [], chunks = []
      const config = { codec: 'avc1.64002a', width, height, framerate: fps, bitrate: 11600000,
        avc: { format: 'annexb' }, latencyMode: 'quality' }
      if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('WebCodecs AVC unavailable')
      let failed
      const encoder = new VideoEncoder({
        output: chunk => {
          const b = new Uint8Array(chunk.byteLength)
          chunk.copyTo(b); chunks.push(b)
          packets.push({ key: chunk.type === 'key', frame: Math.round(chunk.timestamp * fps / 1e6), bytes: b.length })
        }, error: err => { failed = err.message },
      })
      encoder.configure(config)
      const cut = shot.use?.map(x => Math.round(x * fps))
      for (let frame = 0; frame < frames; frame++) {
        if (frame) a.step(a.info.hz / fps)
        a.draw(width, height)
        const stamp = Math.round(frame * 1e6 / fps)
        const video = await a.frame(stamp)
        const keyFrame = frame % fps === 0 || (cut && (frame === cut[0] || frame === cut[0] + cut[1]))
        encoder.encode(video, { keyFrame: !!keyFrame }); video.close()
        if (encoder.encodeQueueSize >= 10) await encoder.flush()
        if (failed) throw new Error(failed)
        const { s, view, cue } = a.sample()
        rows.push({ frame, cue, p: s.p, velocity: s.vel, g: s.load, n: s.normal, height: s.height, sink: s.sink,
          mode: s.mode, surface: s.snow, edge: s.edge, attack: s.attack, lean: s.lean, loss: s.yield,
          launch: s.momentum, omega: s.omega, contact: s.platform, grab: Math.max(s.grabL,s.grabR),
          air: s.air, efh: s.efh, error: s.error, switch: s.switch, outcome: s.landing, view })
      }
      await encoder.flush(); encoder.close(); await a.flush()
      if (packets.length !== frames || packets.some((p, i) => p.frame !== i)) throw new Error('Encoder skipped or reordered frames')
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(new Blob(chunks))
      })
      return { data, packets, rows }
    }, { shot, fps, width, height })
    const bytes = Buffer.from(result.data.split(',')[1], 'base64')
    if (bytes.length < result.rows.length * 550) throw new Error(`Abnormally small video ${shot.id}, inspect readback`)
    const metadata = { mode, info, width, height, fps, shot, packets: result.packets, rows: result.rows }
    await writeFile(`.cache/frames/${shot.id}.h264`, bytes)
    await writeFile(`evidence/telemetry/${shot.id}.json.gz`, gzipSync(JSON.stringify(metadata)))
    console.log(`${shot.id} · ${result.rows.length} frames · ${(bytes.length / 1e6).toFixed(1)} MB · ${info.vendor}`)
  }
})
