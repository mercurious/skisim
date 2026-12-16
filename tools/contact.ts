import { readFile, writeFile } from 'node:fs/promises'
import { along, clamp, mix } from '../src/math.ts'
import { pose, skiPoint } from '../src/pose.ts'
import { unpack } from '../src/recording.ts'
import { line } from '../src/lines.ts'
import { neutral } from '../src/control.ts'
import { Session } from '../src/session.ts'
import { texels } from '../src/snow.ts'

// Independent CPU reconstruction of the two triangles below each ski. Sample
// the quantized, bilinearly filtered displacement texture at mesh vertices,
// *not* the analytic height and sink which positioned the boots. The innermost
// tiles have 32 intervals per 4 m and never morph within a ski length.
function vertex(session: Session, x: number, z: number) {
  const { world, snow } = session.sim
  const a = .5 / texels
  const dent = (snow.depth(x - a, z - a) + snow.depth(x + a, z - a) + snow.depth(x - a, z + a) + snow.depth(x + a, z + a)) * .25
  return Math.fround(world.height(x, z)) - dent
}
function triangle(session: Session, x: number, z: number) {
  const a = Math.floor(x * 8) / 8, b = Math.floor(z * 8) / 8
  const u = (x - a) * 8, w = (z - b) * 8
  const far = vertex(session, a + .125, b + .125)
  const mid = mix(vertex(session, a, b), far, Math.max(u, w))
  if (u > w) return mid + (u - w) * (vertex(session, a + .125, b) - far)
  return mid + (w - u) * (vertex(session, a, b + .125) - far)
}
async function seating(id: string) {
  const { course, run } = await unpack(new Blob([await readFile(`evidence/inputs/${id}.ski`)]))
  const route = line(course), session = new Session(route.terrain, run.drop), u = neutral()
  session.run = run; session.replay()
  const config = session.sim.config
  const gaps: number[] = []
  let highest = -Infinity, worst = Infinity, highAt = '', lowAt = '', loose = 0
  while (!session.ended) {
    const s = session.advance(u)
    if (s.tick % 4 || s.mode !== 'snow' || s.platform >= 0) continue
    const body = pose(s, config, route.terrain)
    for (const leg of body.legs) {
      if (leg.load < .05) continue
      let gap = Infinity
      for (let j = -10; j <= 10; j++) {
        const ratio = j / 12, point = skiPoint(leg, s, config, route.terrain, ratio)
        const half = (config.ski.waist + .032 * ratio * ratio) * .5
        for (const side of [-half, half]) {
          const edge = along(point, leg.frame, side, -.006, 0)
          const surface = triangle(session, Math.fround(edge.x), Math.fround(edge.z))
          gap = Math.min(gap, (Math.fround(edge.y) - surface) * s.normal.y)
        }
      }
      const where = () => `${s.tick}: ${s.snow} ${leg.side < 0 ? 'left' : 'right'} ${leg.load.toFixed(2)} g, ${s.sink.toFixed(3)} m sink`
      if (gap > highest) { highest = gap; highAt = where() }
      if (gap < worst) { worst = gap; lowAt = where() }
      if (gap > .03) loose++
      gaps.push(gap)
    }
  }
  gaps.sort((a, b) => a - b)
  const q = (p: number) => gaps[Math.floor(clamp(p) * (gaps.length - 1))]
  return { id, contacts: gaps.length, median: q(.5), p01: q(.01), p99: q(.99), highest, highAt, worst, lowAt, loose }
}
const selection = process.argv.slice(2)
const result = []
for (const id of selection.length ? selection : ['descent', 'triple', 'linked', 'rollers', 'carve', 'powder', 'smear', 'ice', 'storm',
  'nose', 'tail', 'quarter', 'wind-wall', 'big-cliff', 'cornice']) {
  const r = await seating(id)
  result.push(r); console.log(id, r.contacts, r.highest.toFixed(4), r.highAt, r.worst.toFixed(4), r.lowAt, r.loose)
  if (r.loose) throw new Error(`${id}: ${r.loose} loaded skis above 3 cm clearance; worst at ${r.highAt}`)
}
if (!selection.length) await writeFile('evidence/numbers/mesh-contact.json', JSON.stringify({
  units: 'Signed minimum normal gap (m), both edges across 21 sections of each loaded ski; positive means daylight, negative means penetration. 60 Hz. Elevated decks excluded.', result,
}, null, 2) + '\n')
