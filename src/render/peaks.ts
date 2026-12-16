import { TAU, clamp, cross, hash, mix, smooth, sub, unit, v } from '../math.ts'
import { Mesh } from './mesh.ts'

function terrainNoise(x: number, z: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(z)
  const a = x - i, b = z - j
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), a), mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), a), b)
}

// A distant, world-fixed chain. A fractured crest and branching incised faces use
// different frequency bands so the foothills don't read as scaled copies of it.
export function peaks(seed: number, centerZ: number, datum: number, radius: number) {
  const steps = 1984, rows = 44
  const mesh = new Mesh(steps * (rows + 1))
  const points = []
  for (let j = 0; j <= rows; j++) {
    const row = [], t = j / rows
    for (let i = 0; i < steps; i++) {
      const a = i / steps * TAU, x = Math.sin(a), z = Math.cos(a)
      const shift = .095 * Math.sin(8 * a) + .046 * Math.sin(17 * a + seed)
      const h = terrainNoise(x * 4.5, z * 4.5, seed + 2)
      const chain = 880 + 1300 * h + 360 * Math.sin(9 * a + .48)
      const line = radius + 820 * Math.sin(a * 5 + seed) + (h - .5) * 740
      const off = Math.pow(1 - t, 1.11)
      const r = line - 3590 * off
      const q = a + off * shift
      const f = Math.sin(q) + 2, g = Math.cos(q) + 1
      let ridges = 0, freq = 10, scale = 654
      for (let k = 0; k < 6; k++) {
        const n = terrainNoise(f * freq, g * freq + t * freq * .46, seed + k)
        ridges += scale * (.5 - Math.abs(2 * n - 1))
        freq *= 2.07; scale *= .49
      }
      const y = datum + chain - off * (chain + 650) + ridges * (1.13 - .4 * off) - (j === 0 ? 1600 : 0)
      row.push(v(x * r, y, centerZ + z * r))
    }
    points.push(row)
  }
  for (let j = 0; j <= rows; j++) for (let i = 0; i < steps; i++) {
    const prev = (i + steps - 1) % steps, next = (i + 1) % steps
    const p = points[j][i]
    const right = sub(points[j][next], points[j][prev])
    const slope = sub(points[Math.min(rows, j + 1)][i], points[Math.max(j - 1, 0)][i])
    const n = unit(cross(slope, right))
    const cover = clamp(smooth(.34, .71, n.y) + .42 * smooth(300, 1930, p.y - datum) - .17)
    const offset = mesh.vertex(p, n, v(cover, 0, 0), -5)
    if (j) {
      const q = j * steps + next
      mesh.quad(offset - steps, offset, q, q - steps)
    }
  }
  return mesh
}
