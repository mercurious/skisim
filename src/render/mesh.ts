import { TAU, UP, RIGHT, add, along, basis, cross, dot, length, mad, mul, sub, unit, v, type Basis, type Vec } from '../math.ts'

export const stride = 10
export const vertexLayout: GPUVertexBufferLayout = {
  arrayStride: stride * 4, attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x3' }, { shaderLocation: 3, offset: 36, format: 'float32' },
  ],
}
export const paint = (rgb: number) => v((rgb >> 16) / 255, (rgb >> 8 & 255) / 255, (rgb & 255) / 255)
export type Ring = [position: number, halfWidth: number, depth: number, color?: Vec, forward?: number]
const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]]
export class Mesh {
  vertices: Float32Array<ArrayBuffer>
  indices: Uint32Array<ArrayBuffer>
  count = 0
  size = 0
  constructor(budget = 2048) {
    this.vertices = new Float32Array(budget * stride)
    this.indices = new Uint32Array(budget * 6)
  }
  clear() { this.count = this.size = 0 }
  vertex(p: Vec, n: Vec, rgb: Vec, kind = -1) {
    let i = this.count * stride
    if (i === this.vertices.length) {
      const grown = new Float32Array(i * 2)
      grown.set(this.vertices); this.vertices = grown
    }
    const data = this.vertices
    data[i++] = p.x; data[i++] = p.y; data[i++] = p.z
    data[i++] = n.x; data[i++] = n.y; data[i++] = n.z
    data[i++] = rgb.x; data[i++] = rgb.y; data[i++] = rgb.z
    data[i] = kind
    return this.count++
  }
  triangle(a: number, b: number, c: number) {
    if (this.size === this.indices.length) {
      const grown = new Uint32Array(this.size * 2)
      grown.set(this.indices); this.indices = grown
    }
    this.indices[this.size++] = a; this.indices[this.size++] = b; this.indices[this.size++] = c
  }
  quad(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c); this.triangle(a, c, d)
  }
  face(a: Vec, b: Vec, c: Vec, d: Vec, rgb: Vec, kind = -1, normal?: Vec) {
    const n = normal ?? unit(cross(sub(b, a), sub(d, a)))
    const i = this.vertex(a, n, rgb, kind)
    this.vertex(b, n, rgb, kind); this.vertex(c, n, rgb, kind); this.vertex(d, n, rgb, kind)
    this.quad(i, i + 1, i + 2, i + 3)
  }
  box(p: Vec, frame: Basis, w: number, h: number, d: number, rgb: Vec, kind = -1) {
    const corners = []
    for (let j = 0; j < 8; j++) corners.push(along(p, frame, j & 1 ? w / 2 : -w / 2, j & 2 ? h / 2 : -h / 2, j & 4 ? d / 2 : -d / 2))
    const normals = [mul(frame.r, -1), frame.r, mul(frame.u, -1), frame.u, mul(frame.f, -1), frame.f]
    for (let j = 0; j < 6; j++) {
      const f = faces[j]
      this.face(corners[f[0]], corners[f[1]], corners[f[2]], corners[f[3]], rgb, kind, normals[j])
    }
  }
  // Piecewise elliptical loft, rings expressed along local up. Vary the radius or
  // displace the centre of each ring to tailor a garment around a moving joint.
  loft(p: Vec, frame: Basis, rings: Ring[], color: Vec, sides = 10, kind = -1, wrinkle = 0) {
    for (let j = 0; j < rings.length; j++) {
      const [h, a, b, rgb = color, z = 0] = rings[j]
      const prev = rings[Math.max(0, j - 1)], next = rings[Math.min(j + 1, rings.length - 1)]
      const dy = Math.max(.0001, next[0] - prev[0])
      const offset = this.count
      for (let i = 0; i < sides; i++) {
        const angle = TAU * i / sides
        const x = Math.cos(angle), y = Math.sin(angle)
        const fold = wrinkle * Math.sin(angle * 3 + j * 2.4 + p.x * .6) * Math.cos(2 * angle + p.z * .24)
        const up = -((next[1] - prev[1]) * x * x + (next[2] - prev[2]) * y * y) / dy
        const normal = unit(mad(mad(mul(frame.r, x), frame.f, y), frame.u, up + fold * 2))
        this.vertex(along(p, frame, a * x * (1 + fold), h, b * y * (1 + fold) + z), normal, rgb, kind)
        if (j) {
          const id = offset + i, after = offset + (i + 1) % sides
          this.quad(id - sides, id, after, after - sides)
        }
      }
    }
  }
  ball(p: Vec, frame: Basis, w: number, h: number, d: number, color: Vec, kind = -1, sides = 10) {
    this.loft(p, frame, [[-h, 0, 0], [-h * .74, w * .69, d * .69], [-h * .3, w * .96, d * .96],
      [.32 * h, w * .96, d * .96], [.74 * h, w * .68, d * .68], [h, 0, 0]], color, sides, kind)
  }
  segment(a: Vec, b: Vec, start: number, end: number, color: Vec, kind = -1, sides = 7) {
    const d = sub(b, a), dir = unit(d, UP)
    const f = basis(dir, Math.abs(dot(dir, RIGHT)) < .95 ? RIGHT : UP)
    this.loft(a, f, [[0, start, start], [length(d), end, end]], color, sides, kind)
  }
}

export class Batch {
  private verts?: GPUBuffer
  private indices?: GPUBuffer
  private used = 0
  upload(device: GPUDevice, mesh: Mesh, streaming = false) {
    this.used = mesh.size
    if (mesh.size === 0) return
    const len = mesh.count * stride
    if (!this.verts || this.verts.size < len * 4) {
      this.verts?.destroy()
      this.verts = device.createBuffer({ size: streaming ? mesh.vertices.byteLength : len * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
    }
    if (!this.indices || this.indices.size < mesh.size * 4) {
      this.indices?.destroy()
      this.indices = device.createBuffer({ size: streaming ? mesh.indices.byteLength : mesh.size * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST })
    }
    device.queue.writeBuffer(this.verts, 0, mesh.vertices, 0, len)
    device.queue.writeBuffer(this.indices, 0, mesh.indices, 0, mesh.size)
  }
  draw(pass: GPURenderPassEncoder, instances = 1, first = 0, count = this.used) {
    if (!count) return
    pass.setVertexBuffer(0, this.verts!)
    pass.setIndexBuffer(this.indices!, 'uint32')
    pass.drawIndexed(count, instances, 0, 0, first)
  }
  destroy() { this.verts?.destroy(); this.indices?.destroy() }
}

export function planeQuad(m: Mesh, p: Vec, x: Vec, z: Vec, color: Vec, kind: number) {
  m.face(sub(sub(p, x), z), add(sub(p, x), z), add(add(p, x), z), sub(add(p, x), z), color, kind)
}
