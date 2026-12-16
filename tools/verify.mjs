import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { withPage } from './browser.mjs'
import { load } from './replay.mjs'
import { shots, fps } from './shots.ts'

// A repeatable check for stale evidence after tuning. Compare the actual
// browser simulation and camera against each captured tick; no pixel hashes
// across different GPUs. Independent of the codec and its colour conversion.
const { catalog, hz } = JSON.parse(await readFile('evidence/inputs/manifest.json', 'utf8'))
const results = [], comparisons = []
function difference(a, b) {
  if (typeof a === 'number') return Math.abs(a - b)
  if (!a || typeof a !== 'object') return a === b ? 0 : Infinity
  let delta = 0
  for (const name of Object.keys(a)) delta = Math.max(delta, difference(a[name], b[name]))
  return delta
}
await withPage('local', async (page, open) => {
  await open()
  const ua = await page.evaluate(() => navigator.userAgent)
  for (const entry of catalog) {
    await load(page, entry.id, 'follow')
    const result = await page.evaluate(ticks => {
      const a = window.instrument
      a.step(ticks)
      const s = a.sample().s
      return { tick: s.tick, p: s.p, falls: s.falls, mode: s.mode, landing: s.landing }
    }, entry.ticks)
    const diff = Math.hypot(...['x', 'y', 'z'].map(d => result.p[d] - entry.end[d]))
    assert.equal(result.tick, entry.ticks, entry.id)
    assert.equal(result.falls, entry.falls, entry.id)
    assert.ok(diff < .001, `${entry.id} endpoint differs from Node by ${diff} m`)
    results.push({ id: entry.id, ...result, differenceMetres: diff })
  }
  for (const shot of shots) {
    const bytes = await readFile(`evidence/telemetry/${shot.id}.json.gz`)
    const metadata = JSON.parse(gunzipSync(bytes))
    assert.deepEqual(metadata.shot, shot)
    assert.equal(metadata.rows.length, shot.seconds * fps)
    await load(page, shot.run, shot.view)
    const actual = await page.evaluate(async ({ start, count, stride }) => {
      const a = window.instrument, rows = []
      a.step(start)
      for (let i = 0; i < count; i++) {
        if (i) a.step(stride)
        a.draw(320, 180)
        rows.push(a.telemetry(i))
        if (i % 6 === 5) await a.flush()
      }
      await a.flush()
      return rows
    }, { start: Math.round(shot.from * hz), count: metadata.rows.length, stride: hz / fps })
    let maximum = 0
    for (const [i, row] of actual.entries()) {
      const original = metadata.rows[i]
      assert.equal(original.frame, i)
      assert.equal(row.cue.tick, Math.round(shot.from * hz) + i * hz / fps)
      const error = difference(original, row)
      assert.ok(error < 1e-6, `Telemetry mismatch at ${shot.id} frame ${i}: ${error}`)
      maximum = Math.max(maximum, error)
    }
    comparisons.push({ id: shot.id, frames: actual.length, source: metadata.info.vendor, maximum })
  }
  const comparison = 'Endpoints: Euclidean distance in metres relative to Node, tick count and falls. Clips: maximum absolute numeric component error across each recorded 16:9 view, audio cue and skier telemetry, local Chrome vs captured frames. Not pixel hashes.'
  await writeFile('evidence/numbers/browser-replay.json', JSON.stringify({ ua, comparison, results, comparisons }, null, 2) + '\n')
  console.log(`${results.length} tapes, ${comparisons.length} clips, ${comparisons.reduce((n, s) => n + s.frames, 0)} frames.`,
    { endpointMetres: Math.max(...results.map(r => r.differenceMetres)), telemetry: Math.max(...comparisons.map(s => s.maximum)) })
})
