import { mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { withPage } from './browser.mjs'
import { asahi, environment } from './chrome.mjs'
import { load } from './replay.mjs'
import { zones } from '../src/mountain.ts'

const [mode = 'local', duration, at = '0'] = process.argv.slice(2)
const remote = mode === 'lab', seconds = Number(duration || 360)
const width = remote ? 1920 : 3024, height = remote ? 1080 : 1890
const fps = remote ? 120 : 60, budget = remote ? 8.3 : 16.6
if (!remote && (environment.VK_DRIVER_FILES !== asahi || environment.VK_ICD_FILENAMES !== asahi)) throw new Error('Asahi ICD is not pinned')
const rows = []
let info, ua, end
await withPage(mode, async (page, open) => {
  await open()
  info = await load(page, 'descent', 'follow')
  if (!info.timer) throw new Error('No timestamp-query on this adapter')
  const step = info.hz / fps
  ua = await page.evaluate(async ({ width, height, start }) => {
    const a = window.instrument
    a.step(start)
    for (let i = 0; i < 12; i++) { a.draw(width, height); if (i % 4 === 3) await a.flush() }
    a.record()
    return navigator.userAgent
  }, { width, height, start: Math.round(Number(at) * info.hz) })
  for (let from = 0; from < seconds * fps; from += fps * 10) {
    const count = Math.min(seconds * fps - from, fps * 10)
    const chunk = await page.evaluate(async ({ width, height, from, count, step }) => {
      const a = window.instrument, list = []
      for (let i = 0; i < count; i++) {
        const then = performance.now()
        a.step(step); a.draw(width, height)
        const ms = performance.now() - then
        const { s } = a.sample()
        list.push([s.tick, s.p.z, s.speed, s.mode, s.snow, ms])
        if (i % 6 === 5 || i === count - 1) await a.flush()
      }
      for (let i = 0; i < count; i++) list[i].push(a.samples[from + i])
      return { list, end: a.sample().s }
    }, { width, height, from, count, step })
    rows.push(...chunk.list); end = chunk.end
    if (seconds >= 60 && rows.length % (fps * 60) === 0) console.log(`${mode}: ${rows.length / fps}s, z ${end.p.z.toFixed(1)} m, ${end.falls} falls`)
  }
})
if (rows.some(row => !(row[6] > 0))) throw new Error('Missing timestamp; retry with a shorter submission group')
function summary(items, col) {
  const values = items.map(r => r[col]).sort((a, b) => a - b)
  const q = n => +values[Math.ceil(values.length * n) - 1].toFixed(4)
  return { count: values.length, mean: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(4), median: q(.5),
    p95: q(.95), p99: q(.99), p999: q(.999), worst: q(1), over: values.filter(n => n > budget).length }
}
const byZone = zones.map((zone, i) => {
  const segment = rows.filter(r => r[1] >= zone.z && r[1] < (zones[i + 1]?.z ?? Infinity))
  return segment.length ? { zone: zone.name, gpu: summary(segment, 6), cpu: summary(segment, 5) } : null
}).filter(Boolean)
const stats = { mode, ua, info, icd: remote ? undefined : asahi, width, height, fps, budget, seconds, step: info.hz / fps,
  gpu: summary(rows, 6), cpu: summary(rows, 5), byZone, end: { tick: end.tick, p: end.p, falls: end.falls },
  columns: ['tick', 'z_m', 'speed_mps', 'state', 'surface', 'cpu_ms', 'gpu_ms'],
  worst: [...rows].sort((a, b) => b[6] - a[6]).slice(0, 10),
  worstCPU: [...rows].sort((a, b) => b[5] - a[5]).slice(0, 10) }
console.log(mode, `${width}×${height}`, stats.gpu, stats.cpu, stats.worst[0])
const path = duration ? '.cache/perf' : 'evidence/performance'
await mkdir(path, { recursive: true })
await writeFile(`${path}/${mode}.json`, JSON.stringify(stats, null, 2) + '\n')
const csv = [stats.columns.join(','), ...rows.map(r => r.map(v => typeof v === 'number' ? +v.toFixed(6) : v).join(','))]
await writeFile(`${path}/${mode}.csv.gz`, gzipSync(csv.join('\n') + '\n'))
