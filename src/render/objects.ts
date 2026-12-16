import { TAU, UP, add, basis, direction, mad, mul, random, unit, v } from '../math.ts'
import type { Prop } from '../props.ts'
import { paint, type Mesh } from './mesh.ts'

const bark = paint(0x493d35), snow = paint(0xeef5ff), needles = paint(0x1a3e44), old = paint(0x142f35)
const slate = paint(0x514f52), orange = paint(0xff4b0b), pole = paint(0x222b36)
export function object(m: Mesh, obj: Prop, lod: number) {
  const { p, height: h, width, seed, type } = obj
  const rng = random(seed + 1)
  const b = basis(UP, direction(rng() * TAU))
  if (type === 'marker') {
    m.segment(mad(p, UP, -.18), mad(p, UP, h), width, width, orange, -1, 6)
    m.segment(mad(p, UP, h * .73), mad(p, UP, h * .84), width * 1.03, width * 1.03, pole, -1, 6)
    return
  }
  if (type === 'boulder') {
    const n = basis(unit(v(rng() * .4, 1, .3)), b.f)
    m.loft(p, n, [[-h * .58, width, width * .64], [.3 * h, width, width * .65], [.85 * h, width * .61, width * .35], [h, 0, 0]], slate, 7, -4, .19)
    m.loft(p, n, [[.68 * h, .78 * width, width * .54], [.9 * h, width * .65, width * .44], [1.02 * h, .45 * width, .35 * width], [1.16 * h, 0, 0]], snow, 9, -4, .09)
    return
  }
  const base = mad(p, UP, -.15 * h)
  if (lod < 3) m.segment(base, mad(p, UP, h * .87), h * .024, h * .009, bark, -4, 6)
  const layers = lod === 0 ? 13 : lod === 1 ? 10 : lod === 2 ? 6 : 3
  const sides = lod < 2 ? 9 : 6
  const lean = mul(b.r, (rng() - .5) * .094 * h)
  for (let j = 0; j < layers; j++) {
    const t = j / layers, y = (.105 + .83 * t) * h
    const r = width * (.85 + .3 * rng()) * Math.pow(1 - t, .76)
    const pos = add(mad(p, UP, y), mul(lean, t))
    const rot = basis(UP, direction(j * 2.37 + seed))
    const step = (.76 + .4 * rng()) * h / layers
    m.loft(pos, rot, [[0, r, r], [.75 * step, .7 * r, .74 * r], [1.71 * step, 0, 0]], j % 2 ? needles : old, sides, -4, .3)
    m.loft(pos, rot, [[.41 * step, .93 * r, .92 * r], [.8 * step, .77 * r, .8 * r], [1.84 * step, 0, 0]], snow, sides, -4, .24)
  }
}
