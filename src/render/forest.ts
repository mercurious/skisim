import type { View } from '../camera.ts'
import { DEG, hash, TAU, v, type Vec } from '../math.ts'
import { Mountain } from '../mountain.ts'
import { cellSize, propAt, type Prop } from '../props.ts'
import type { Terrain } from '../terrain.ts'
import { Batch, Mesh } from './mesh.ts'
import { object } from './objects.ts'

export const instanceLayout: GPUVertexBufferLayout = {
  arrayStride: 32, stepMode: 'instance', attributes: [
    { shaderLocation: 4, offset: 0, format: 'float32x4' }, { shaderLocation: 5, offset: 16, format: 'float32x4' },
  ],
}
const block = cellSize * 10, radius = 624, variants = 7
interface Site { p: Vec, h: number, sin: number, cos: number, scale: number, type: number, tint: number }
interface Cluster { sites: Site[], used: number }
interface Family { tree: Batch, members: Site[], first: number, count: number }

export class Forest {
  private families: Family[] = []
  private blocks = new Map<number, Cluster>()
  private data = new Float32Array(32768 * 8)
  private instances: GPUBuffer
  private queue: GPUQueue
  private centerX = Infinity
  private centerZ = Infinity
  private world?: Terrain
  private generation = 0
  constructor(device: GPUDevice) {
    this.queue = device.queue
    this.instances = device.createBuffer({ size: this.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
    const mesh = new Mesh()
    for (let i = 0; i < 5 * variants + 4; i++) {
      mesh.clear()
      const type = i < 5 * variants ? 'fir' : i === 5 * variants + 3 ? 'marker' : 'boulder'
      const height = type === 'fir' ? 10 : type === 'marker' ? 1.74 : 2
      const width = type === 'fir' ? 2.2 : type === 'marker' ? .032 : 2.4
      object(mesh, { type, height, width, p: v(), seed: 19493 + (i % variants) * 151 }, type === 'fir' ? Math.floor(i / variants) : 0)
      const tree = new Batch()
      tree.upload(device, mesh)
      this.families.push({ tree, members: [], first: 0, count: 0 })
    }
  }
  private cluster(t: Terrain, x: number, z: number): Cluster {
    const sites: Site[] = []
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) {
      const prop = propAt(t, x * 10 + i, z * 10 + j)
      if (prop) sites.push(site(prop))
    }
    return { sites, used: this.generation }
  }
  private place(t: Terrain, p: Vec) {
    const x = Math.floor(p.x / 8), z = Math.floor(p.z / 8)
    if (this.world !== t) { this.world = t; this.blocks.clear() }
    else if (x === this.centerX && z === this.centerZ) return
    this.centerX = x; this.centerZ = z; this.generation++
    for (const f of this.families) f.members.length = 0
    const far = t instanceof Mountain ? radius : 328
    const ax = Math.floor((p.x - far) / block), az = Math.floor((p.z - far) / block)
    const bx = Math.floor((p.x + far) / block), bz = Math.floor((p.z + far) / block)
    for (let j = az; j <= bz; j++) for (let i = ax; i <= bx; i++) {
      const key = i + j * 65536
      let batch = this.blocks.get(key)
      if (!batch) { batch = this.cluster(t, i, j); this.blocks.set(key, batch) }
      batch.used = this.generation
      for (const obj of batch.sites) {
        const d2 = (obj.p.x - p.x) ** 2 + (obj.p.z - p.z) ** 2
        if (d2 > far * far || (obj.type >= variants && d2 > 190 * 190)) continue
        const level = d2 < 112 ** 2 ? 0 : d2 < 182 ** 2 ? 1 : d2 < 265 ** 2 ? 2 : d2 < 385 ** 2 ? 3 : 4
        this.families[obj.type < variants ? level * variants + obj.type : obj.type].members.push(obj)
      }
    }
    for (const [key, batch] of this.blocks) if (batch.used !== this.generation) this.blocks.delete(key)
  }
  prepare(t: Terrain, p: Vec, view: View, aspect: number) {
    this.place(t, p)
    const data = this.data, tan = Math.tan(view.fov * DEG * .5), { eye, r, u, f } = view
    let used = 0
    for (const family of this.families) {
      family.first = used / 8
      for (const q of family.members) {
        const dx = q.p.x - eye.x, dy = q.p.y - eye.y + q.h * .5, dz = q.p.z - eye.z
        const d2 = dx * dx + dz * dz
        if (d2 > 112 * 112) {
          const z = f.x * dx + f.y * dy + f.z * dz
          if (z < -q.h || Math.abs(r.x * dx + r.y * dy + r.z * dz) > z * tan * aspect + q.h * (1 + tan * aspect)
            || Math.abs(u.x * dx + u.y * dy + u.z * dz) > z * tan + q.h * (1 + tan)) continue
        }
        data[used++] = q.p.x; data[used++] = q.p.y; data[used++] = q.p.z; data[used++] = q.scale
        data[used++] = q.cos; data[used++] = q.sin; data[used++] = q.tint; data[used++] = q.h
      }
      family.count = used / 8 - family.first
    }
    if (used) this.queue.writeBuffer(this.instances, 0, data, 0, used)
  }
  draw(pass: GPURenderPassEncoder, shadows: boolean) {
    pass.setVertexBuffer(1, this.instances)
    for (let i = 0; i < this.families.length; i++) {
      if (shadows && i >= variants && i < 5 * variants) continue
      const group = this.families[i]
      if (group.count) group.tree.draw(pass, group.count, group.first)
    }
  }
}
function site(prop: Prop): Site {
  const { p, seed, height: h } = prop
  const angle = TAU * hash(seed, 4, 4), variant = hash(seed, 11, 55)
  const type = prop.type === 'fir' ? Math.floor(variant * variants) : 5 * variants + (prop.type === 'marker' ? 3 : Math.floor(variant * 3))
  return { p, h, type, scale: h / (prop.type === 'fir' ? 10 : prop.type === 'marker' ? 1.74 : 2),
    cos: Math.cos(angle), sin: Math.sin(angle), tint: .92 + .16 * hash(seed, 5, 17) }
}
