import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { shots, fps } from './shots.ts'

const output = 'evidence/frames'
await mkdir(output, { recursive: true })
const index = []
const plates = [
  ['06', 'edge-change', 122], ['16', 'edge-pov', 122],
  ['17', 'takeoff', 102], ['18', 'takeoff-pov', 102], ['08', 'grab', 151],
  ['17', 'touchdown', 224], ['18', 'touchdown-pov', 224],
  ['09', 'spin-open', 210], ['10', 'offaxis', 165], ['10', 'switch-touchdown', 239],
  ['25', 'cliff-takeoff', 101], ['30', 'cliff-touchdown-pov', 236], ['27', 'wall', 96], ['26', 'nose', 86],
  ['21', 'release', 182], ['21', 'recovery', 274], ['07', 'compression', 182],
]
for (const [n, label, center] of plates) {
  const shot = shots.find(s => s.id.startsWith(n))
  const start = center - 5, end = center + 6
  const input = `evidence/clips/${shot.id}.mp4`
  const telemetry = JSON.parse(gunzipSync(await readFile(`evidence/telemetry/${shot.id}.json.gz`)))
  const region = shot.view === 'pov' ? 'scale=512:288' : 'crop=900:800:510:280,scale=432:384'
  const path = `${output}/${label}.jpg`
  execFileSync('ffmpeg', ['-v','error','-y','-i',input,'-vf',`select=between(n\\,${start}\\,${end}),${region},tile=4x3:padding=2:color=0x263a4b`,
    '-frames:v','1','-q:v','2','-update','1',path])
  index.push({ label, input, path, start, end, fps, frames: telemetry.rows.slice(start, end + 1).map(({ frame, cue, g, mode, height, edge, grab, p, omega }) => ({
    frame, tick: cue.tick, g, mode, edgeDegrees: edge * 180 / Math.PI, grab, height, z: p.z, rotation: Math.hypot(omega.x, omega.y, omega.z),
  })) })
}
for (const shot of shots.filter(s => s.view === 'overhead')) {
  const input = `evidence/clips/${shot.id}.mp4`, frame = shot.seconds * fps - 1
  const path = `${output}/${shot.run}.png`
  execFileSync('ffmpeg', ['-v','error','-y','-i',input,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1','-update','1',path])
  index.push({ label: shot.run, input, path, frame })
}
await writeFile(`${output}/index.json`, JSON.stringify(index, null, 2) + '\n')
console.log(`${plates.length} sets of 12 consecutive frames; two overhead stills`)
