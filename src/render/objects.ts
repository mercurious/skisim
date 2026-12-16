import { TAU, UP, blend, cross, direction, hash, mad, mix, mul, random, sub, unit, v, type Vec } from '../math.ts'
import type { Prop } from '../props.ts'
import { paint, type Mesh } from './mesh.ts'

const bark = paint(0x493a33), needles = paint(0x244944), old = paint(0x112b30), tips = paint(0x365951)
const snow = paint(0xf5f8ff), blue = paint(0xb8cfe5), rime = paint(0x7596ac)
const slate = paint(0x454955), shale = paint(0x706964), orange = paint(0xff4b0b), pole = paint(0x222b36)

export function object(m: Mesh, obj: Prop, lod: number) {
  const { p, height: h, width, type } = obj
  if (type === 'marker') {
    m.segment(mad(p, UP, -.18), mad(p, UP, h), width, width, orange, -1, 6)
    m.segment(mad(p, UP, h * .73), mad(p, UP, h * .84), width * 1.03, width * 1.03, pole, -1, 6)
  } else if (type === 'boulder') {
    const axis = direction(TAU * hash(0, 0, obj.seed))
    crag(m, p, axis, width, h, obj.seed, lod)
    const foot = mad(mad(p, axis, width * .31), v(axis.z, 0, -axis.x), -width * .64)
    crag(m, foot, axis, width * .51, h * (.4 + .24 * hash(0, 1, obj.seed)), obj.seed + 1, lod + 1)
  } else fir(m, obj, lod)
}

// One spiral of boughs, not horizontal skirts. At the golden angle, the two
// nearest neighbours below a bud are three and two buds back. Join those
// diamonds into the shaded heart of the tree, or the whole crown far away.
const buds = 26
function fir(m: Mesh, { p, height: h, width, seed }: Prop, lod: number) {
  const rng = random(seed + 1)
  const start = TAU * rng(), base = .235 + .075 * rng(), spread = width * (.85 + .21 * rng())
  const weight = .72 + .38 * rng(), wind = direction(TAU * rng()), bend = (.04 + .14 * rng()) * width
  m.segment(mad(p, UP, -.1 * h), mad(p, UP, .82 * h), .026 * h, .009 * h, bark, -4, lod < 2 ? 8 - lod * 2 : lod === 2 ? 4 : 3)
  const bottom = m.vertex(mad(p, UP, (base - .095) * h), v(0, -1, 0), old, -4)
  const top = m.vertex(mad(mad(p, UP, h), wind, bend), UP, snow, -4)
  const heart: number[] = []
  for (let j = 0; j < buds; j++) {
    const t = (j + .66 * rng()) / buds
    const f = direction(start + j * 2.399963 + (rng() - .5) * .43)
    const y = h * mix(base, .958, t)
    const radius = spread * (1 - t * (.61 + .32 * t)) * (.78 + .39 * rng())
    const drop = h * .035 + radius * (.39 + .38 * rng())
    const sweep = (rng() - .5) * .39
    const breadth = .36 + .14 * rng()
    const load = weight * (.5 + .65 * rng() + .18 * t) * (1 + .18 * (wind.x * f.x + wind.z * f.z))
    const origin = mad(mad(p, UP, y), wind, bend * t * t)
    // Branch space: across, vertical in units of sag, then along the limb.
    const point = (x: number, up: number, z: number, nx: number, ny: number, nz: number, color: Vec) => {
      const side = x + sweep * z * z
      const q = v(origin.x + (z * f.x + side * f.z) * radius, origin.y + up * drop, origin.z + (z * f.z - side * f.x) * radius)
      return m.vertex(q, unit(v(nz * f.x + nx * f.z, ny, nz * f.z - nx * f.x)), color, -4)
    }
    if (lod >= 3) {
      const out = lod === 3 ? .7 : .9 + .51 * sweep
      const cover = lod === 3 ? load : load * .54 - sweep
      heart.push(point(0, lod === 3 ? -.13 : -.46, out, 0, .62, 1, blend(needles, snow, Math.min(1, cover))))
      if (lod === 3) point(0, -1, 1, 0, -.6, 1, old)
      continue
    }
    const root = point(0, -.13, .34, 0, -.3, 1, j >= buds - 3 ? rime : old)
    heart.push(root)
    const left = point(-breadth, -.62 + sweep, .61, -1, -.22, .12, needles)
    const right = point(breadth, -.62 - sweep, .61, 1, -.22, .12, needles)
    const tip = point(0, -1, 1, 0, -.45, 1, tips)
    const depth = .42 * load, span = breadth * (.55 + .48 * load)
    if (lod === 2) {
      // A folded dark underside and a four-point mantle share the same
      // shoulders and hanging tip as the fully modelled bough.
      m.quad(root, right, tip, left)
      const peak = point(0, depth - .14, .37, 0, 1, .4, snow)
      const l = point(-span * 1.1, -.41 + sweep, .63, -1, .24, .3, snow)
      const r = point(span * 1.1, -.41 - sweep, .63, 1, .24, .3, snow)
      const lip = point(0, -.63, .94, 0, .2, 1, blue)
      m.quad(peak, l, lip, r)
      m.quad(root, left, l, peak); m.quad(root, peak, r, right)
      m.quad(left, tip, lip, l); m.quad(right, r, lip, tip)
      continue
    }
    const keel = point(0, -.82, .56, 0, -1, .16, old)
    const ridge = point(0, -.18, .58, 0, 1, .5, needles)
    const edge = (a: number, b: number) => {
      m.triangle(ridge, a, b); m.triangle(keel, b, a)
    }
    edge(root, left); edge(right, root)
    for (let side = -1; side <= 1; side += 2) {
      const shoulder = side < 0 ? left : right
      const x = breadth * side, dy = -sweep * side
      const thorn = point(x * .85, -.87 + dy, .85, side, -.5, .7, tips)
      if (lod === 1) {
        if (side < 0) { edge(shoulder, thorn); edge(thorn, tip) }
        else { edge(tip, thorn); edge(thorn, shoulder) }
      } else {
        const notch = point(x * .71, -.72 + dy, .69, side, -.45, .2, old)
        const fork = point(x * .36, -.79 + dy, .8, side, -.25, .6, needles)
        if (side < 0) { edge(shoulder, notch); edge(notch, thorn); edge(thorn, fork); edge(fork, tip) }
        else { edge(tip, fork); edge(fork, thorn); edge(thorn, notch); edge(notch, shoulder) }
        // Shorter pendent sprays break up the lower edge under the snow.
        const fringe = point(x * 1.16, -.79 + dy, .64, side, -.16, .25, needles)
        const end = point(x * .89, -.91 - .23 * hash(j, side, seed) + dy, .73, side, -.64, .45, tips)
        m.triangle(shoulder, fringe, end); m.triangle(shoulder, end, keel); m.triangle(keel, end, fringe)
      }
    }
    // Snow settles along a sloping spine. Rounded lips project past the
    // needles; the smaller, off-axis clump curls down over one fork.
    const pillow = (x: number, y: number, z: number, w: number, height: number, length: number, n: number, small: boolean) => {
      const peak = point(x, y + height, z, 0, 1, .49, snow)
      const under = point(x, y - height * .71, z, 0, -1, 0, rime)
      for (let k = 0; k < n; k++) {
        const a = TAU * k / n, u = Math.sin(a), d = Math.cos(a)
        const rough = .91 + .18 * hash(j, k + 7, seed)
        const dx = w * u * rough * (1 - d * .19), dz = length * d * rough
        const rise = -.87 * dz - sweep * u + (rough - 1) * .62
        const lip = point(x + dx, y + rise - .14 * height, z + dz, u, -.22, d, blue)
        const next = k + 1 === n ? under + 1 : lip + (small ? 1 : 2)
        m.triangle(under, next, lip)
        if (small) m.triangle(peak, lip, next)
        else {
          const cap = point(x + dx * .74, y + rise * .74 + height * .74, z + dz * .74, u, 1, d + .57, snow)
          m.quad(lip, next, next + 1, cap); m.triangle(peak, cap, next + 1)
        }
      }
    }
    const flank = hash(j, 0, seed) < .5 ? -1 : 1
    pillow(.045 * flank, -.28, .5, span, depth, .33 + load * .12, lod ? 5 : 8, false)
    if (!lod) pillow(flank * span * .53, -.48 - sweep * flank, .72, span * .52, depth * .73, .24, 6, true)
  }
  const bud = (i: number) => i < 0 ? bottom : i >= buds ? top : heart[i]
  for (let j = 0; j < buds + 5; j++) {
    const a = bud(j), b = bud(j - 5), left = bud(j - 3), right = bud(j - 2)
    const end = lod === 3 && j < buds ? a + 1 : b
    if (left !== a && left !== b) {
      m.triangle(left, end, a)
      if (end !== b) m.triangle(left, b, end)
    }
    if (right !== a && right !== b) {
      m.triangle(a, end, right)
      if (end !== b) m.triangle(end, b, right)
    }
    if (lod === 3 && j < 2) {
      m.triangle(bud(j + 2), end, a); m.triangle(a, end, bud(j + 3))
    }
  }
}

// Cleavage planes meet at hard edges. The drift shares the exact broken
// rock rim but rolls over it with smooth normals and a blue undercut.
function crag(m: Mesh, p: Vec, f: Vec, w: number, h: number, seed: number, lod: number) {
  const n = 8
  const rake = .15 + .25 * hash(0, 2, seed), depth = .57 + .26 * hash(0, 3, seed)
  const at = (x: number, y: number, z: number) => v(p.x + w * (f.z * x + f.x * z), p.y + h * y, p.z + w * (f.z * z - f.x * x))
  const summit = m.vertex(at(rake, 1.06, -.08), UP, snow, -4)
  const face = (a: Vec, b: Vec, c: Vec, tint: Vec) => {
    const normal = unit(cross(sub(b, a), sub(c, a)))
    const i = m.vertex(a, normal, tint, -4)
    m.vertex(b, normal, tint, -4); m.vertex(c, normal, tint, -4)
    m.triangle(i, i + 1, i + 2)
  }
  let foot = p, breakline = p, rim = p, prev = 0
  for (let i = 0; i <= n; i++) {
    const j = i % n, a = (j + .39 * hash(j, 4, seed)) * TAU / n
    const u = Math.cos(a), d = Math.sin(a), extent = .83 + .3 * hash(j, 5, seed)
    const x = u * extent, z = d * extent * depth
    const top = .65 + .17 * u + .18 * hash(j, 6, seed)
    const ledge = .53 + .31 * hash(j, 7, seed)
    const b = lod < 2 ? at(x * .92 - .14, -.92, z) : at(x * 1.27 - .15, -.92, z * 1.27)
    const r = at(x * ledge + rake * .63, top, z * ledge - .06)
    const normal = v(f.z * u + f.x * d, 0, f.z * d - f.x * u)
    const tint = blend(slate, shale, hash(j, 9, seed))
    if (lod >= 3) {
      const base = m.vertex(b, normal, slate, -4)
      m.vertex(r, normal, tint, -4)
      if (i) m.quad(base - 4, base - 3, base + 1, base)
    } else {
      if (lod < 2) {
        const k = at(x, .07 + .32 * hash(j, 8, seed), z)
        if (i) {
          face(foot, breakline, k, mul(tint, .79)); face(foot, k, b, slate)
          face(breakline, rim, r, tint); face(breakline, r, k, mul(tint, .88))
        }
        breakline = k
      } else if (i) m.face(foot, rim, r, b, tint, -4)
      m.vertex(r, mul(UP, -1), rime, -4)
    }
    const lower = m.vertex(mad(r, normal, w * .068), unit(mad(normal, UP, -.25)), blue, -4)
    const upper = m.vertex(at(x * ledge * .88 + rake * .7, mix(top, 1.05, .59), z * ledge * .88 - .06), unit(mad(normal, UP, 1.2)), snow, -4)
    if (i) {
      m.quad(prev - 1, prev, lower, lower - 1)
      m.quad(prev, prev + 1, upper, lower); m.triangle(prev + 1, summit, upper)
    }
    foot = b; rim = r; prev = lower
  }
}
