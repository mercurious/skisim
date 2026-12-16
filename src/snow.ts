import { HZ, type Settings } from './config.ts'
import { clamp, smooth } from './math.ts'
import type { State } from './sim.ts'

export const texels = 16, metres = 8, resolution = metres * texels, historyTicks = HZ * 15
// Absolute depression in metres (low byte) and brushed surface fraction (high).
// Every texel denotes a world-fixed square, independent of terrain LOD.
export interface SnowTile { pixels: Uint16Array<ArrayBuffer>, revision: number }
interface Stroke { tile: SnowTile, changes: number[] }
interface Entry { tick: number, strokes: Stroke[] }
const key = (x: number, z: number) => z * 65536 + x
export class Snowfield {
  private tiles = new Map<number, SnowTile>()
  private history: Entry[] = []
  private latest = 0
  recording = false
  tile(x: number, z: number) { return this.tiles.get(key(x, z)) }
  depth(x: number, z: number) {
    const ix = Math.floor(x * texels), iz = Math.floor(z * texels)
    const tile = this.tile(ix >> 7, iz >> 7)
    if (!tile) return 0
    return (tile.pixels[(ix & 127) + (iz & 127) * resolution] & 255) / 255
  }
  rewind(tick: number) {
    while (this.latest > tick) {
      const slot = this.history[this.latest % historyTicks]
      if (slot?.tick === this.latest) {
        for (let i = slot.strokes.length - 1; i >= 0; i--) {
          const { tile, changes } = slot.strokes[i]
          for (let k = changes.length - 1; k >= 0; k--) {
            const prev = changes[k]
            tile.pixels[prev >>> 16] = prev & 65535
          }
          tile.revision++
        }
        slot.strokes.length = 0
      }
      this.latest--
    }
  }
  step(s: State, c: Settings) {
    this.latest = s.tick
    if (s.mode !== 'snow' || s.pressure < .025 || s.tick % 2 !== 0) return
    const snow = c[s.snow]
    if (snow.sink < .002) return
    const crush = s.sink
    const pivot = Math.abs(Math.sin(s.attack + s.butter))
    const skid = smooth(.11, 4, Math.abs(s.slip))
    const powder = smooth(.036, .32, snow.sink)
    const excavated = Math.max(powder, smooth(.012, .068, crush))
    const breadth = .055 + .184 * excavated + .37 * pivot + .08 * skid
    const pigment = .085 + .2 * skid + .17 * powder
    let entry: Entry | undefined
    if (this.recording) {
      const slot = s.tick % historyTicks
      entry = this.history[slot] ??= { tick: 0, strokes: [] }
      entry.tick = s.tick; entry.strokes.length = 0
    }
    const f = s.frame.f, r = s.frame.r, stance = c.ski.stance * .5 * (1 + .17 * Math.abs(s.lean))
    const d = Math.max(.001, Math.hypot(f.x, f.z))
    const dx = f.x / d, dz = f.z / d
    const half = (.215 + .52 * excavated) * d
    for (const sign of [-1, 1]) {
      const shift = sign * stance + Math.sign(s.edge) * (s.switch ? -.034 : .034)
      const x = s.p.x + r.x * shift + f.x * sign * s.lean * .077
      const z = s.p.z + r.z * shift + f.z * sign * s.lean * .077
      this.sweep(x, z, dx, dz, half, breadth, crush, pigment, entry)
    }
    if (s.tick - s.impactTick <= 2 && s.impactTick !== -1) {
      const force = clamp(s.thump * .84)
      this.sweep(s.p.x, s.p.z, dx, dz, .45 * d, .42 + .44 * force, crush, .29 * force, entry)
    }
  }
  private sweep(x: number, z: number, dx: number, dz: number, half: number, radius: number, depth: number, pigment: number, entry?: Entry) {
    const w = Math.abs(dx) * half + radius, h = Math.abs(dz) * half + radius
    const minX = Math.floor((x - w) * texels), maxX = Math.ceil((x + w) * texels)
    const minZ = Math.floor((z - h) * texels), maxZ = Math.ceil((z + h) * texels)
    const r2 = radius * radius
    for (let tz = minZ >> 7; tz <= maxZ >> 7; tz++) for (let tx = minX >> 7; tx <= maxX >> 7; tx++) {
      const at = key(tx, tz)
      let tile = this.tiles.get(at)
      if (!tile) {
        tile = { pixels: new Uint16Array(resolution * resolution), revision: 0 }
        this.tiles.set(at, tile)
      }
      const xo = tx * resolution, zo = tz * resolution
      const left = Math.max(xo, minX), right = Math.min(xo + resolution - 1, maxX)
      const top = Math.max(zo, minZ), bottom = Math.min(zo + resolution - 1, maxZ)
      let changes: number[] | undefined, touched = false
      for (let j = top; j <= bottom; j++) {
        const b = (j + .5) / texels - z
        for (let i = left; i <= right; i++) {
          const a = (i + .5) / texels - x
          const proj = clamp(a * dx + b * dz, -half, half)
          const sq = (a - proj * dx) ** 2 + (b - proj * dz) ** 2
          if (sq >= r2) continue
          const falloff = smooth(r2, r2 * .19, sq)
          const idx = i - xo + (j - zo) * resolution
          const old = tile.pixels[idx]
          const dep = Math.max(old & 255, Math.round(255 * depth * falloff))
          const dark = Math.max(old >>> 8, Math.round(255 * pigment * falloff))
          const next = (dark << 8) | dep
          if (next === old) continue
          if (entry) {
            if (!changes) { changes = []; entry.strokes.push({ tile, changes }) }
            changes.push((idx << 16) | old)
          }
          touched = true
          tile.pixels[idx] = next
        }
      }
      if (touched) tile.revision++
    }
  }
}
