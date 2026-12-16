import type { Surface } from './config.ts'
import { deckHeight, deckNormal, type Works } from './works.ts'
import { DEG, TAU, smooth, unit, v, type Vec } from './math.ts'

export interface Terrain {
  seed: number
  works?: Works
  height(x: number, z: number): number
  kind(x: number, z: number, h: number, dx: number, dz: number): Surface
}
export interface Ground { h: number, n: Vec, kind: Surface, platform: number }
export function support(t: Terrain, x: number, z: number, y: number, current = -1): Ground {
  const d = t.works?.surface(x, z, y, current)
  if (!d) return sample(t, x, z)
  return { h: deckHeight(d, x, z), n: deckNormal(d, x), kind: d.material, platform: d.id }
}
export function sample(t: Terrain, x: number, z: number, step = .085): Ground {
  const h = t.height(x, z)
  const dx = (t.height(x + step, z) - t.height(x - step, z)) / (2 * step)
  const dz = (t.height(x, z + step) - t.height(x, z - step)) / (2 * step)
  return { h, n: unit(v(-dx, 1, -dz)), kind: t.kind(x, z, h, dx, dz), platform: -1 }
}
export function slope(pitch: number, surface: Surface = 'groom'): Terrain {
  const m = Math.tan(pitch * DEG)
  return { seed: 1, height: (_, z) => -z * m, kind: () => surface }
}
export const wave = { period: 21, height: .58, start: 10, count: 5 }
export function rollers(z: number) {
  const d = z - wave.start
  const width = wave.period * wave.count
  const envelope = smooth(-6, 5, d) * smooth(width + 6, width - 5, d)
  return wave.height * envelope * Math.sin(d / wave.period * TAU)
}
export function range(seed = 1949, pitch = 12): Terrain {
  const m = Math.tan(pitch * DEG)
  return {
    seed,
    height(x, z) {
      const lane = smooth(26, 43, x) * smooth(86, 72, x)
      const swale = smooth(-28, -62, x) * (.41 * Math.sin(z * .16 + .08 * x) + .28 * Math.cos(x * .4))
      return -z * m + (lane ? lane * rollers(z) : 0) + swale
    },
    kind(x) { return x > 86 ? 'ice' : x < -28 ? 'powder' : 'groom' },
  }
}
