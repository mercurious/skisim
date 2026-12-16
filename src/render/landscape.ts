import { materials } from '../config.ts'
import { Mountain, bottom } from '../mountain.ts'
import { clamp, dot, sub, unit, v, type Vec } from '../math.ts'
import type { View } from '../camera.ts'
import type { Terrain } from '../terrain.ts'
import { Batch, Mesh } from './mesh.ts'
import { peaks } from './peaks.ts'

const tileSide = 16, maxLevel = 7, divisions = 32
const heights = new Float64Array((divisions + 3) ** 2)
interface Tile {
  batch: Batch, center: Vec, radius: number, used: number
}
function terrainPatch(mesh: Mesh, world: Terrain, x: number, z: number, level: number) {
  const size = tileSide * 2 ** level, d = size / divisions, n = divisions + 1, w = n + 2
  let low = Infinity, high = -Infinity
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const h = world.height(x + i * d, z + j * d)
    heights[(j + 1) * w + i + 1] = h
    low = Math.min(low, h); high = Math.max(high, h)
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = (j + 1) * w + i + 1, p = v(x + i * d, heights[q], z + j * d)
    const dx = (heights[q + 1] - heights[q - 1]) / (2 * d), dz = (heights[q + w] - heights[q - w]) / (2 * d)
    const normal = unit(v(-dx, 1, -dz))
    const kind = materials.indexOf(world.kind(p.x, p.z, p.y, dx, dz))
    // Error against the parent triangulation, for distance-continuous LOD.
    const stride = (i & 1) + (j & 1) * w
    const delta = .5 * (heights[q - stride] + heights[q + stride]) - p.y
    const cover = kind === 10 ? -1 : kind === 1 || kind === 13 ? 1 : 0
    const idx = mesh.vertex(p, normal, v(delta, size, cover), kind)
    if (i && j) mesh.quad(idx - n - 1, idx - 1, idx, idx - n)
  }
  // Skirts meet the next coarser patch even where alternate edge vertices diverge.
  for (let edge = 0; edge < 4; edge++) {
    let last = 0
    for (let j = 0; j < n; j++) {
      const q = edge < 2 ? j * n + edge * divisions : j + (edge - 2) * divisions * n
      const idx = q * 10, data = mesh.vertices
      const p = v(data[idx], data[idx + 1] - d * 1.4, data[idx + 2])
      const i = mesh.vertex(p, v(data[idx + 3], data[idx + 4], data[idx + 5]), v(data[idx + 6], size, data[idx + 8]), data[idx + 9])
      if (j) mesh.quad(last, i - 1, i, q)
      last = q
    }
  }
  return { center: v(x + size * .5, (low + high) * .5, z + size * .5), radius: .5 * Math.hypot(size, size, high - low) }
}

export class Landscape {
  private world: Terrain
  private gpu: GPUDevice
  private tiles = new Map<number, Tile>()
  private pending = new Map<number, { x: number, z: number, level: number }>()
  private free: Batch[] = []
  private mesh = new Mesh(8192)
  private generation = 0
  private distance = new Batch()
  private oldX = Infinity
  private oldZ = Infinity
  constructor(device: GPUDevice, t: Terrain) {
    this.world = t
    this.gpu = device
    const large = t instanceof Mountain
    this.distance.upload(device, peaks(t.seed, large ? bottom * .5 : 900, large ? 450 : t.height(0, 0) - 1570, large ? 8900 : 5500))
  }
  private visit(x: number, z: number, level: number, cx: number, cz: number, forecast: boolean) {
    const size = tileSide * 2 ** level
    const d = Math.max(Math.abs(x + .5 * size - cx), Math.abs(z + .5 * size - cz)) - size * .5
    if (level > -2 && d < size * 1.26) {
      const half = size / 2
      for (let i = 0; i < 4; i++) this.visit(x + (i & 1) * half, z + (i >> 1) * half, level - 1, cx, cz, forecast)
      return
    }
    const key = (z * 65536 + x) * 16 + level
    const old = this.tiles.get(key)
    if (old) {
      if (!forecast) old.used = this.generation
      else old.used = Math.max(old.used, this.generation - 1)
    } else if (forecast) {
      if (!this.pending.has(key)) this.pending.set(key, { x, z, level })
    } else this.make(key, x, z, level, this.generation)
  }
  private make(key: number, x: number, z: number, level: number, used: number) {
    this.mesh.clear()
    const bounds = terrainPatch(this.mesh, this.world, x, z, level)
    const batch = this.free.pop() ?? new Batch()
    batch.upload(this.gpu, this.mesh)
    this.tiles.set(key, { ...bounds, batch, used })
  }
  private cover(cx: number, cz: number, forecast: boolean) {
    const span = tileSide * 2 ** maxLevel
    const ox = Math.floor(cx / span), oz = Math.floor(cz / span)
    for (let i = ox - 1; i <= ox + 1; i++) for (let j = oz - 1; j <= oz + 1; j++) {
      this.visit(i * span, j * span, maxLevel, cx, cz, forecast)
    }
  }
  center(p: Vec, vel: Vec) {
    const cx = Math.round(p.x / 2) * 2, cz = Math.round(p.z / 2) * 2
    if (cx === this.oldX && cz === this.oldZ && !this.pending.size) return
    const start = performance.now()
    if (cx !== this.oldX || cz !== this.oldZ) {
      this.oldX = cx; this.oldZ = cz
      this.generation++
      this.pending.clear()
      this.cover(cx, cz, false)
      // Build the next rings in small batches between cell crossings. Draw
      // exactly the current cover; prefetch timing cannot alter a replay.
      const speed = Math.hypot(vel.x, vel.z)
      if (speed > 1) for (let i = 1; i <= 4; i++) {
        this.cover(cx + 2 * Math.round(vel.x * i / speed), cz + 2 * Math.round(vel.z * i / speed), true)
      }
      for (const [key, tile] of this.tiles) if (tile.used < this.generation - 2) {
        this.free.push(tile.batch)
        this.tiles.delete(key)
      }
    }
    for (const [key, q] of this.pending) {
      if (performance.now() - start > 1.35) break
      this.make(key, q.x, q.z, q.level, this.generation - 1)
      this.pending.delete(key)
    }
  }
  draw(pass: GPURenderPassEncoder, view: View, aspect: number, shadow: boolean) {
    const tan = Math.tan(view.fov * Math.PI / 360)
    for (const tile of this.tiles.values()) {
      if (tile.used !== this.generation) continue
      const d = sub(tile.center, view.eye), r = tile.radius
      if (shadow) {
        if (Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)) > 106 + r) continue
      } else {
        const z = dot(d, view.f)
        if (z < -r || Math.abs(dot(d, view.u)) > z * tan + r * (1 + tan) || Math.abs(dot(d, view.r)) > z * tan * aspect + r * (1 + tan * aspect)) continue
      }
      tile.batch.draw(pass)
    }
    if (!shadow) this.distance.draw(pass)
  }
  destroy() {
    for (const t of this.tiles.values()) t.batch.destroy()
    for (const batch of this.free) batch.destroy()
    this.distance.destroy()
  }
}

// One periodic multiscale field, plus two independent crystal bands. CPU mips
// let hardware take over when individual snow grains fall below a pixel.
export function texture(device: GPUDevice) {
  const side = 512, levels = Math.log2(side) + 1
  const tex = device.createTexture({ size: [side, side], format: 'rgba8unorm', mipLevelCount: levels,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
  let seed = 3985
  const noise = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  let bytes = new Uint8Array(side * side * 4)
  const values = new Float32Array(side * side)
  for (let i = 0; i < values.length; i++) values[i] = noise()
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const j = (y * side + x) * 4
    let sum = 0, amp = .43
    for (let k = 64; k >= 1; k /= 2) {
      const q = x - x % k, r = y - y % k, a = x % k / k, b = y % k / k
      const f = r * side, g = ((r + k) % side) * side, l = (q + k) % side
      sum += amp * ((1 - b) * (values[f + q] * (1 - a) + values[f + l] * a) + b * (values[g + q] * (1 - a) + values[g + l] * a))
      amp *= .61
    }
    bytes[j] = noise() * 256; bytes[j + 1] = noise() * 256
    bytes[j + 2] = noise() * 256; bytes[j + 3] = clamp(sum) * 255
  }
  for (let i = 0, w = side; i < levels; i++, w /= 2) {
    device.queue.writeTexture({ texture: tex, mipLevel: i }, bytes, { bytesPerRow: w * 4 }, [w, w])
    if (w === 1) break
    const smaller = new Uint8Array(w * w)
    for (let y = 0; y < w; y += 2) for (let x = 0; x < w; x += 2) for (let j = 0; j < 4; j++) {
      const q = (y * w + x) * 4 + j
      smaller[(y * w + 2 * x) + j] = (bytes[q] + bytes[q + 4] + bytes[q + 4 * w] + bytes[q + 4 * w + 4] + 2) >> 2
    }
    bytes = smaller
  }
  return tex
}
