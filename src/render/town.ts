import { UP, FORWARD, add, basis, mad, random, v, type Vec } from '../math.ts';
import type { Terrain } from '../terrain.ts';
import { deckHeight, deckNormal, roadZ, type Deck } from '../works.ts';
import { Batch, Mesh, paint } from './mesh.ts';

const building = basis(UP, FORWARD)
const snow = paint(0xf7fbff), joinery = paint(0x45271c), beam = paint(0x311f1c), dark = paint(0x17222e)
const frame = paint(0xa07149), stone = paint(0x837d73), pale = paint(0xd3c7aa), fence = paint(0x765037)
const light = paint(0xffae46), pane = paint(0x597485), orange = paint(0xf35717), teal = paint(0x128780)
const steel = paint(0x929fa3), asphalt = paint(0x393a41)
const walls = [0x926144, 0xb18866, 0xb8b2a5, 0x875038, 0xc6a372, 0x985439].map(paint)

function panel(m: Mesh, d: Deck, left: number, right: number, z1: number, z2: number, dh: number, color: Vec, kind: number) {
  const vertex = (x: number, z: number) => v(x, deckHeight(d, x, z) + dh, z)
  const n = deckNormal(d, (left + right) * .5)
  m.face(vertex(left, z1), vertex(left, z2), vertex(right, z2), vertex(right, z1), color, kind, n)
}
function cap(m: Mesh, d: Deck, x1: number, x2: number, depth: number, color: Vec, kind: number) {
  const z1 = d.start, z2 = d.end
  panel(m, d, x1, x2, z1, z2, 0, color, kind)
  const a = v(x1, deckHeight(d, x1, z1), z1), b = v(x1, deckHeight(d, x1, z2), z2)
  const c = v(x2, deckHeight(d, x2, z2), z2), e = v(x2, deckHeight(d, x2, z1), z1)
  const below = (p: Vec) => mad(p, UP, -depth)
  m.face(below(a), below(e), below(c), below(b), beam, -9)
  for (const [p, q, n] of [[a, b, v(-1)], [b, c, FORWARD], [c, e, v(1)], [e, a, v(0, 0, -1)]]) {
    const fascia = kind === -10 ? snow : kind === -12 ? stone : joinery
    m.face(p, q, below(q), below(p), fascia, kind, n)
    if (kind === -10) m.segment(below(p), below(q), .105, .105, beam, -9)
  }
}
function chalet(m: Mesh, d: Deck, world: Terrain) {
  const rng = random(d.seed), { x, half: w, start, end } = d
  const z = .5 * (start + end), span = end - start, ridge = d.crown
  const wall = walls[Math.floor(rng() * walls.length)]
  const base = world.height(x + w, end) - 2
  const eave = deckHeight(d, x + w - .6, end - .52) - .21
  const block = (cx: number, y: number, cz: number, width: number, h: number, depth: number, color: Vec, kind = -9) => {
    m.box(v(cx, y, cz), building, width, h, depth, color, kind)
  }
  const height = Math.max(1.4, eave - base)
  block(x, base + height * .5, z, w * 2 - 1.28, height, span - 1.04, wall)
  block(x, base + height * .18, z, w * 2 - 1.15, height * .36, span - .92, stone, -4)
  const cuts = [x - w, x - ridge, x + ridge, x + w]
  for (let k = 0; k < 3; k++) {
    const roofColor = d.linked && k === 1 ? frame : snow
    cap(m, d, cuts[k], cuts[k + 1], .26, roofColor, d.linked && k === 1 ? -9 : -10)
    for (const side of [-1, 1]) {
      const pz = z + side * (.5 * span - .51)
      const x1 = Math.max(x - w + .6, cuts[k]), x2 = Math.min(x + w - .6, cuts[k + 1])
      const a = v(x1, deckHeight(d, x1, pz) - .2, pz), b = v(x2, deckHeight(d, x2, pz) - .2, pz)
      m.face(v(x1, eave - .2, pz), a, b, v(x2, eave - .2, pz), joinery, -9, v(0, 0, side))
    }
  }
  const shutter = [paint(0x752a1e), paint(0x254b49), paint(0x32516e)][Math.floor(rng() * 3)]
  const rows = eave - world.height(x + w, z) > 4.86 ? 2 : 1
  for (const sign of [-1, 1]) {
    const edge = x + sign * (w - .58)
    const sideTop = (az: number) => deckHeight(d, x + w - .61, az) - .28
    const a = start + .51, b = end - .51
    m.face(v(edge, eave - .22, a), v(edge, sideTop(a), a), v(edge, sideTop(b), b), v(edge, eave - .22, b), wall, -9, v(sign))
    for (let i = 0; i < rows; i++) {
      const y = eave - 1.56 - 2.42 * i
      const pz = z + sign * (.5 * span - .47)
      block(x, y + 1.02, pz, 2 * w - .83, .17, .23, joinery)
      block(edge, y + 1.02, z, .22, .17, span - .76, joinery)
      for (let j = -1; j <= 1; j++) {
        const wx = x + j * w * .48, wz = z + j * span * .276
        const glass = rng() > .47 ? light : pane
        const material = glass === light ? -11 : -2
        block(wx, y, pz, 1.53, 1.54, .13, beam)
        block(wx, y, pz + sign * .088, 1.27, 1.31, .065, glass, material)
        block(wx, y, pz + sign * .13, .052, 1.37, .055, pale)
        block(wx, y + .17, pz + sign * .13, 1.33, .055, .055, pale)
        block(wx, y - .73, pz, 1.72, .127, .38, snow, -10)
        block(edge, y, wz, .16, 1.55, 1.6, beam)
        block(edge + sign * .105, y, wz, .054, 1.25, 1.38, glass, material)
        block(edge + sign * .15, y, wz, .05, 1.28, .07, pale)
        block(edge + sign * .12, y - .71, wz, .34, .11, 1.83, snow, -10)
        for (const q of [-1, 1]) block(edge + sign * .08, y, wz + q * .995, .123, 1.48, .334, shutter)
      }
    }
    if (rows === 2 || d.linked) {
      const y = eave - 2.59
      block(edge + sign * .47, y, z, 1.17, .185, span - .78, joinery)
      block(edge + sign, y + .94, z, .136, .14, span - .73, snow, -10)
      for (let q = a; q < b; q += .58) block(edge + sign, y + .45, q, .09, .92, .17, frame)
    }
  }
  const cx = x + .54 * w, cz = z + .23 * span, cy = deckHeight(d, cx, cz)
  block(cx, cy + .56, cz, 1, 2.22, .83, stone, -4)
  block(cx, cy + 1.66, cz, 1.3, .18, 1.14, dark)
  block(cx, cy + 1.8, cz, 1.34, .16, 1.19, snow, -10)
  for (let i = 0; i < 5; i++) {
    const q = start + (.15 + rng() * .71) * span, side = rng() > .5 ? 1 : -1
    const p = v(x + side * (w - .19), deckHeight(d, x + side * (w - .19), q) - .17, q)
    m.ball(p, building, .32, .19, .61, snow, -10, 7)
  }
}
function bridge(m: Mesh, d: Deck, t: Terrain) {
  cap(m, d, -d.half, d.half, .67, asphalt, -12)
  for (const side of [-1, 1]) {
    // Abutments are buried in the banks. The clear central span is real.
    const x = side * (d.half - .42), y = deckHeight(d, x, roadZ) - 2.15
    m.box(v(x, y, roadZ), building, 1.15, 4.1, 8.5, stone, -4)
    const edge = roadZ + side * 4
    for (let q = -39; q <= 39; q += 2.6) {
      const y = t.height(q, edge)
      const top = Math.abs(q) < d.half ? deckHeight(d, q, edge) : y
      m.box(v(q, top + .47, edge), building, .118, .94, .12, dark, -2)
    }
    for (const up of [.49, .91]) m.box(v(0, deckHeight(d, 0, edge) + up, edge), building, 78, .108, .15, up > .7 ? snow : steel, -2)
    for (let x = -220; x < 218; x += 4.4) {
      const az = roadZ + side * 3.56
      const ground = (u: number, z: number) => v(u, (Math.abs(u) < d.half ? deckHeight(d, u, z) : t.height(u, z)) + .019, z)
      m.face(ground(x, az), ground(x, az + .12), ground(x + 4.4, az + .12), ground(x + 4.4, az), pale, -1, UP)
      if (side > 0) m.face(ground(x, roadZ), ground(x, roadZ + .11), ground(x + 2.6, roadZ + .11), ground(x + 2.6, roadZ), light, -1, UP)
    }
  }
  for (const z of [d.start, d.end]) {
    const top = deckHeight(d, 0, z)
    for (let i = -6; i <= 6; i++) {
      m.box(v(i * 1.78, top - .34, z), building, 1.742, .56, .21, i % 2 ? stone : pale, -4)
    }
  }
}
function park(m: Mesh, d: Deck, t: Terrain) {
  const { start, end, x, half } = d
  if (d.type === 'stairs') {
    const steps = 27, stride = (end - start) / steps
    for (let i = 1; i <= steps; i++) {
      const z = start + stride * i, top = deckHeight(d, x, z)
      m.box(v(x, top - .10, z - .5 * stride), building, half * 2, .2, stride, frame, -9)
      m.box(v(x, top - .034, z - .024), building, half * 2, .068, .05, pale)
    }
  } else if (d.type === 'box') {
    cap(m, d, x - half, x + half, .48, frame, -9)
    for (const side of [-1, 1]) {
      const edge = x + (half - .03) * side
      panel(m, d, edge - .047, edge + .047, start, end, .008, steel, -2)
      const a = v(edge + .045 * side, d.top - .1, start), b = v(a.x, deckHeight(d, edge, end) - .1, end)
      m.face(a, b, mad(b, UP, -.34), mad(a, UP, -.34), teal, -1, v(side))
    }
  }
  if (d.type !== 'box') {
    const width = d.type === 'rail' ? .19 : half + .064
    const up = d.type === 'rail' ? -.064 : .87
    for (const q of [-width, width]) {
      const a = v(x + q, d.top + up, start), b = v(x + q, deckHeight(d, x, end) + up, end)
      m.segment(a, b, .064, .064, orange, -2, 12)
      m.segment(mad(a, UP, .028), mad(b, UP, .028), .039, .039, steel, -2, 10)
      for (let j = 0; j <= 5; j++) {
        const z = start + (end - start) * j / 5
        m.segment(v(a.x, t.height(a.x, z) - .1, z), v(a.x, deckHeight(d, x, z) + up, z), .047, .047, fence, -2)
      }
    }
  }
}
function liftLine(m: Mesh, t: Terrain) {
  const steelBlue = paint(0x405767), pad = paint(0xe9531a)
  const tops: Vec[] = []
  for (const p of t.works!.towers) {
    const top = mad(p, UP, 13.5)
    m.segment(mad(p, UP, -.6), top, .42, .23, steelBlue, -2, 10)
    m.segment(mad(p, UP, -.26), mad(p, UP, 2.1), .61, .61, pad, -1, 10)
    m.box(top, building, 7.6, .45, .65, steelBlue, -2)
    for (const side of [-1, 1]) {
      m.segment(mad(top, UP, -2.57), add(top, v(3.22 * side)), .16, .16, steelBlue, -2)
      m.box(add(top, v(3.22 * side, .29, 0)), building, .52, .31, 3.76, dark)
    }
    tops.push(top)
  }
  for (let j = 1; j < tops.length; j++) for (const sign of [-1, 1]) {
    const a = tops[j - 1], b = tops[j]
    const point = (u: number) => v(a.x + 3.22 * sign, a.y + (b.y - a.y) * u + .43 - 10 * u * (1 - u), a.z + (b.z - a.z) * u)
    for (let k = 0; k < 12; k++) m.segment(point(k / 12), point((k + 1) / 12), .043, .043, dark, -2, 4)
    const carrier = point(sign < 0 ? .34 : .63)
    m.segment(carrier, mad(carrier, UP, -1.78), .061, .061, dark)
    m.box(mad(carrier, UP, -1.96), building, 3.1, .36, 1.24, steelBlue)
    m.box(add(carrier, v(0, -1.6, -.52 * sign)), building, 3, .59, .18, dark)
  }
}

export class Town {
  private districts: { from: number, to: number, batch: Batch }[] = []
  constructor(device: GPUDevice, t: Terrain) {
    if (!t.works) return
    const m = new Mesh(32768)
    const add = (from: number, to: number) => {
      const batch = new Batch()
      batch.upload(device, m); m.clear()
      this.districts.push({ from, to, batch })
    }
    liftLine(m, t); add(2730, 4330)
    for (const d of t.works.decks) if (d.start < 4500) park(m, d, t)
    add(3640, 4320)
    for (let z = 5000; z < 5500; z += 100) {
      for (const d of t.works.decks) {
        if (d.start < z || d.start >= z + 100) continue
        if (d.type === 'road') bridge(m, d, t)
        else if (d.type === 'roof') chalet(m, d, t)
        else park(m, d, t)
      }
      add(z, z + 130)
    }
  }
  draw(pass: GPURenderPassEncoder, z: number, shadows: boolean) {
    const margin = shadows ? 106 : 1750
    for (const district of this.districts) if (z > district.from - margin && z < district.to + margin) district.batch.draw(pass)
  }
  destroy() { for (const d of this.districts) d.batch.destroy() }
}
