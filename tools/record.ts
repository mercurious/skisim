import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { HZ, defaults } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { line } from '../src/lines.ts'
import { pack, unpack } from '../src/recording.ts'
import { Session } from '../src/session.ts'
import { airInput, throws } from '../src/sets.ts'
import { shots } from './shots.ts'
import { keys } from '../test/keyboard.ts'

const output = 'evidence/inputs'
await mkdir(output, { recursive: true })
const lengths: Record<string, number> = { descent: 362, triple: 27, jump: 6, cliff: 5, flat: 5, road: 5, box: 5, shoreline: 7 }
lengths['keys-back'] = lengths['keys-spin'] = 6
lengths.cornice = lengths['wind-wall'] = lengths.tail = 5
for (const key of ['backflip', 'frontflip', 'spin', 'offaxis', 'switch']) {
  lengths[key] = 6
  lengths[`${key}-short`] = 7
}
for (const shot of shots) lengths[shot.run] = Math.max(lengths[shot.run] || 0, shot.from + shot.seconds)
const catalog = []
for (const [id, seconds] of Object.entries(lengths)) {
  const keyboard = id.startsWith('keys-') ? keys(id) : undefined
  const course = keyboard ? 'jump' : id === 'descent' ? 'mountain' : id === 'triple' ? 'park' : id === 'storm' ? 'glades' : id
  const route = line(course), u = neutral(), c = defaults()
  if (id === 'storm') { c.weather.overcast = .79; c.weather.snowfall = .82; c.weather.drift = -4.4 }
  const recording = new Session(route.terrain, route.drop, c)
  const events = []
  const jumps = [throws.backflip, throws.spin, throws.offaxis]
  for (let i = 0; i < seconds * HZ; i++) {
    const s = recording.state, before = s.mode
    if (id === 'triple') {
      const at = s.p.z < 3850 ? 0 : s.p.z < 4050 ? 1 : 2
      airInput(s, jumps[at], u, 3735 + 210 * at)
    } else if (keyboard) keyboard(s, c, u)
    else route.steer(s, c, u)
    recording.advance(u)
    if (before !== s.mode) events.push({ tick: s.tick, mode: s.mode, x: s.p.x, z: s.p.z, speed: s.speed, efh: s.efh,
      duration: s.lastAir, landing: s.landing, switch: s.switch, momentum: s.momentum })
  }
  const blob = await pack(course, recording.run)
  const saved = await unpack(blob)
  if (saved.run.tape.length !== recording.state.tick) throw new Error(`Wrong duration for ${id}`)
  const bytes = new Uint8Array(await blob.arrayBuffer())
  await writeFile(`${output}/${id}.ski`, bytes)
  const s = recording.state
  catalog.push({ id, course, seed: route.terrain.seed, start: route.drop, ticks: s.tick, seconds, events, end: s.p, falls: s.falls,
    controlsSHA256: createHash('sha256').update(saved.run.tape.data).digest('hex') })
  console.log(`${id}: ${s.tick} steps · ${events.length} changes of state · ${s.falls} falls`)
}
await writeFile(`${output}/manifest.json`, JSON.stringify({ hz: HZ, catalog }, null, 2) + '\n')
