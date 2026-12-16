import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { audit } from '../src/audit.ts'
import { DT, HZ } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { cliffRange } from '../src/features.ts'
import { line } from '../src/lines.ts'
import { DEG, heading, length, wrap } from '../src/math.ts'
import { Mountain, bottom } from '../src/mountain.ts'
import { unpack } from '../src/recording.ts'
import { Clock, Session } from '../src/session.ts'
import { throws, under } from '../src/sets.ts'
import { Simulation, type State } from '../src/sim.ts'
import { measureThrow } from '../test/air.ts'
import { motion } from '../test/motion.ts'
import { linked, powder, roller, terminal, turn } from '../test/range.ts'
import { soak } from '../test/soak.ts'
import { driftArc, edgePath, limitSweep, timedDrop } from '../test/paths.ts'

const output = 'evidence/numbers'
await mkdir(output, { recursive: true })
async function save(name: string, data: unknown) {
  await writeFile(`${output}/${name}.json`, JSON.stringify(data, null, 2) + '\n')
}
async function input(name: string) {
  const bytes = await readFile(`evidence/inputs/${name}.ski`)
  const { course, run } = await unpack(new Blob([bytes]))
  const replay = new Session(line(course, run.seed).terrain, run.drop)
  replay.run = run; replay.replay()
  return replay
}
const u = neutral()
const minute = await input('descent')
const hashes: { fps: number, tick: number, digest: string }[] = []
for (const fps of [24, 30, 59, 60, 90, 120, 144, 165, 240]) {
  const clock = new Clock()
  minute.replay()
  for (let i = 0; i < fps * 60; i++) clock.advance(1 / fps, () => minute.advance(u))
  const digest = createHash('sha256').update(JSON.stringify(minute.state)).digest('hex')
  hashes.push({ fps, tick: minute.state.tick, digest })
}
assert.ok(hashes.every(h => h.tick === HZ * 60 && h.digest === hashes[0].digest))
await save('determinism', { input: 'descent.ski', seed: minute.sim.world.seed, hz: HZ, seconds: 60, hashes, state: minute.state })
const range = {
  straight: { standing: terminal(0), tuck: terminal(1) },
  carve: { radiusTarget: 20 * Math.cos(45 * DEG), firm: turn('groom', 12.3), fast: turn('groom', 23), ice: turn('ice', 12.3) },
  track: edgePath(), drift: driftArc(), gripSweep: limitSweep(),
  linked: linked(), rollers: { standing: roller('passive'), tuck: roller('tuck'), pumping: roller('pump'), absorbing: roller('flex') },
  powder: { slowDepth: powder(3), fastDepth: powder(21), bank: turn('powder', 12.3) },
}
await save('range', range)
const flights = []
for (const [name, plan] of Object.entries(throws)) {
  let azimuth = 0, minUp = 1, peakHold = 0, headingLast = 0, first = true
  const log = (s: State) => {
    if (s.mode !== 'air') return
    const angle = heading(s.frame.f)
    if (!first) azimuth += wrap(angle - headingLast) / DEG
    headingLast = angle; first = false
    minUp = Math.min(minUp, s.frame.u.y)
    if (s.grabR === 1 || s.grabL === 1) peakHold += DT
  }
  const full = measureThrow(plan, .86, log)
  const short = under[name] ? measureThrow({ ...plan, ...under[name] }) : undefined
  const saved = await input(name)
  while (saved.state.impactTick < 0 && !saved.ended) saved.advance(u)
  assert.equal(saved.state.landing, full.landing)
  assert.equal(saved.state.impactTick, full.landingTick)
  assert.equal(saved.state.efh, full.efh)
  flights.push({ name, full, short, azimuth, minUp, peakHold, relativeL: full.rateError / length(full.momentum), relativePath: full.error / full.z })
}
const drops = []
for (const surface of ['groom', 'ice', 'powder'] as const) for (const pitch of [35, 0]) {
  const sim = new Simulation(cliffRange(6, pitch, surface), { x: 0, z: -3, speed: 12 })
  for (let i = 0; i < HZ * 3; i++) {
    const s = sim.step(u)
    if (s.impactTick !== i + 1) continue
    drops.push({ surface, pitch, measuredPitch: Math.acos(s.normal.y) / DEG, height: 6, duration: s.lastAir,
      normalSpeed: s.normalSpeed, efh: s.efh, outcome: s.landing })
    break
  }
}
const triple = await input('triple'), chain = []
while (!triple.ended) {
  const s = triple.advance(u)
  if (s.impactTick === s.tick) chain.push({ tick: s.tick, duration: s.lastAir, efh: s.efh, x: s.p.x, z: s.p.z,
    raw: s.rawError / DEG, trimmed: s.error / DEG, outcome: s.landing, switch: s.switch })
}
assert.ok(chain.length === 3 && chain.every(j => j.outcome === 'clean'))
const timing = [1, 2, 2.5, 2.95, 3.5].flatMap(height => (['still', 'absorb', 'extend'] as const).map(plan => timedDrop(height, plan)))
await save('flight', { flights, drops, timing, chain, spot: measureThrow({ ...throws.backflip, hips: -.785, shoulders: -.785 }) })
const terrain = new Mountain(1949)
const auditRows = terrain.takeoffs.map(f => audit(terrain, f))
// Sensitivity is not an acceptance filter: a slower trajectory can catch the
// knuckle and a faster one can miss the receiving slope completely.
const alternatives = []
for (const site of terrain.takeoffs) for (const fraction of [.9, .95, 1, 1.05, 1.1]) for (const yaw of [-7, 0, 7]) {
  if (fraction === 1 && yaw === 0) continue
  const speed = site.speed * fraction
  try {
    const hit = audit(terrain, { ...site, speed }, 9.81, yaw)
    alternatives.push({ id: site.id, fraction, yaw, speed, lx: hit.lx, lz: hit.lz, efh: hit.efh })
  } catch (e) {
    if (!(e instanceof Error) || !e.message.includes('no ballistic landing')) throw e
    alternatives.push({ id: site.id, fraction, yaw, speed, note: e.message })
  }
}
await save('sensitivity', alternatives)
const metrics = []
for (const seed of [1949, 1, 2, 44, 89, 342, 7548, 810021, 402177]) {
  const m = new Mountain(seed), arcs = m.takeoffs.map(site => audit(m, site))
  metrics.push({ seed, vertical: m.height(0, 0) - m.height(0, bottom), count: arcs.length,
    worst: Math.max(...arcs.map(a => a.efh)), shortest: Math.min(...arcs.map(a => a.seconds)) })
}
const names = ['id', 'type', 'x', 'z', 'elevation', 'speed', 'angle', 'alongX', 'lx', 'lz', 'ly', 'slope', 'material', 'seconds', 'clearance', 'normal', 'efh'] as const
const rows = [names.join(','), ...auditRows.map(row => names.map(n => typeof row[n] === 'number' ? (row[n] as number).toFixed(5) : row[n]).join(','))]
await writeFile(`${output}/terrain.csv`, rows.join('\n') + '\n')
await save('terrain', { units: 'm, s, m/s, degrees. lx/lz/ly = first landing. Positive launch angle rises. Normal = impact speed. EFH = equivalent fall height.',
  seed: terrain.seed, metrics, auditRows })
const poses = ['linked', 'carve', 'rollers', 'powder', 'jump', 'backflip', 'frontflip', 'spin', 'offaxis', 'switch', 'park',
  'lodge', 'tunnel', 'rail', 'nose', 'tail', 'cornice', 'big-cliff', 'quarter', 'wind-wall', 'mountain']
await save('motion', { cadence: 60, units: 'SI, degrees at 16:9. Eye clearance in m. Framing: maximum normalized distance from centre, 1 at border. POV tips: snow frames with running ends in frustum (tails in switch), not occlusion. Tip framing uses ends in front of the eye only.',
  runs: poses.map(id => motion(id, id === 'mountain' ? 360 : id === 'park' ? 27 : 5.5)) })
const results = soak()
await save('soak', results)
console.log('Identical minute at', hashes.length, 'cadences. Tested', metrics.reduce((n, s) => n + s.count, 0), 'launches.')
console.table(drops)
console.table(chain)
console.log(results)
