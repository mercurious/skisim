import { metres, resolution, type SnowTile, type Snowfield } from '../snow.ts'
import type { Vec } from '../math.ts'

const grid = 16
export const imprintSpan = metres * grid
export class Imprint {
  texture: GPUTexture
  private slots: (SnowTile | undefined)[] = []
  private revision = new Int32Array(grid * grid)
  private clear = new Uint16Array(resolution * resolution)
  private queue: GPUQueue
  constructor(device: GPUDevice) {
    this.queue = device.queue
    this.texture = device.createTexture({ label: 'Compacted snow', size: [resolution * grid, resolution * grid], format: 'rg8unorm',
      usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING })
  }
  update(field: Snowfield, p: Vec) {
    const x = Math.floor(p.x / metres) - grid / 2, z = Math.floor(p.z / metres) - grid / 2
    for (let j = z; j < z + grid; j++) for (let i = x; i < x + grid; i++) {
      const a = i & (grid - 1), b = j & (grid - 1), q = a + b * grid
      const tile = field.tile(i, j)
      if (tile === this.slots[q] && (!tile || tile.revision === this.revision[q])) continue
      this.slots[q] = tile; this.revision[q] = tile?.revision ?? 0
      this.queue.writeTexture({ texture: this.texture, origin: [a * resolution, b * resolution] },
        tile?.pixels ?? this.clear, { bytesPerRow: resolution * 2 }, [resolution, resolution])
    }
  }
}
