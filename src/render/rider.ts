import { DT, type Settings } from '../config.ts'
import { TAU, along, blend, clamp, cross, dot, length, mad, mul, sub, unit, v, type Basis, type Vec } from '../math.ts'
import { bone, skiPoint, type Leg, type Pose } from '../pose.ts'
import type { State } from '../sim.ts'
import type { Terrain } from '../terrain.ts'
import { paint, type Mesh } from './mesh.ts'

const shell = paint(0xff481e), flame = paint(0xff6929), red = paint(0xcb2918), oxblood = paint(0x912625)
const navy = paint(0x192739), dark = paint(0x101925), black = paint(0x090f19), slate = paint(0x354658)
const pants = paint(0x2c4059), fabric = paint(0x3b5169), steel = paint(0x99a9ae), white = paint(0xf2efe1)
const amber = paint(0xff9a14), ice = paint(0xb4ede9), mint = paint(0x49e3d2), ocean = paint(0x087d92)
const sides = [-1, 1]

// Cloth sections start at the zipper and wind around the body. Keep the folds
// in garment space: neither a turn nor a rewind changes where a crease lives.
const width = 16
const pattern = Array.from({ length: width }, (_, i) => {
  const a = TAU * i / width, x = Math.sin(a), z = Math.cos(a)
  return { x, z, fold: .68 * Math.sin(3 * a) - .42 * Math.sin(5 * a),
    dart: Math.abs(x) + .23 * x + .25 * z, side: Math.abs(x) > .87 }
})

// Successive rings may cross a joint and change basis. A dye change splits
// just the seam vertices for a hard colour boundary, not a break in the cloth.
class Panels {
  m: Mesh
  last = -1
  step = 1
  dye = shell
  pos = v()
  normal = v()
  constructor(m: Mesh) { this.m = m }
  row(p: Vec, b: Basis, h: number, rx: number, rz: number, dye: Vec, tilt = 0, ripple = 0, bias = 0, dart = 0) {
    const { m, pos, normal, last, step } = this
    const split = last >= 0 && dye !== this.dye, jump = split ? 2 : 1
    const start = m.count
    for (let i = 0; i < width; i++) {
      const cut = pattern[i], { x, z } = cut, fold = ripple * cut.fold
      const dx = (rx + fold) * x, dz = (rz + fold) * z
      const dy = h + bias * x + dart * cut.dart + 1.4 * fold
      const ny = tilt + fold * 21
      pos.x = p.x + b.r.x * dx + b.u.x * dy + b.f.x * dz
      pos.y = p.y + b.r.y * dx + b.u.y * dy + b.f.y * dz
      pos.z = p.z + b.r.z * dx + b.u.z * dy + b.f.z * dz
      normal.x = b.r.x * x + b.u.x * ny + b.f.x * z
      normal.y = b.r.y * x + b.u.y * ny + b.f.y * z
      normal.z = b.r.z * x + b.u.z * ny + b.f.z * z
      if (split) m.vertex(pos, normal, cut.side && this.dye === shell ? red : this.dye)
      m.vertex(pos, normal, cut.side && dye === shell ? red : dye)
      if (last >= 0) {
        const j = (i + 1) % width
        m.quad(last + i * step, last + j * step, start + j * jump, start + i * jump)
      }
    }
    this.last = start + jump - 1
    this.step = jump
    this.dye = dye
  }
}

// Small soft pads have a single vertex at each pole rather than a collapsed ring.
function pad(m: Mesh, p: Vec, f: Basis, x: number, y: number, z: number, dye: Vec, count = 10) {
  const bottom = m.vertex(mad(p, f.u, -y), mul(f.u, -1), dye)
  m.loft(p, f, [[-.74 * y, .68 * x, .68 * z], [-.3 * y, .96 * x, .96 * z],
    [.3 * y, .96 * x, .96 * z], [.74 * y, .68 * x, .68 * z]], dye, count)
  const top = m.vertex(mad(p, f.u, y), f.u, dye)
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count
    m.triangle(bottom, bottom + 1 + i, bottom + 1 + j)
    m.triangle(top, top - count + j, top - count + i)
  }
}

// Bend both pieces around the same cross-section, with the outside of the
// elbow/knee at +f. The pole selected by the IK defines this plane even at reach.
function jointFrames(a: Vec, b: Vec, c: Vec) {
  const lower = unit(sub(b, a)), upper = unit(sub(c, b)), r = unit(cross(upper, lower))
  const frame = (u: Vec) => ({ r, u, f: cross(r, u) })
  return { lower: frame(lower), middle: frame(unit(blend(lower, upper, .5))), upper: frame(upper) }
}

function zip(m: Mesh, a: Vec, b: Vec, f: Basis, pull: Vec, wind: number) {
  const slider = mad(b, f.f, .009)
  m.segment(a, b, .007, .007, dark, -1, 5)
  m.box(slider, f, .016, .022, .009, steel, -2)
  m.segment(slider, along(slider, f, .009 + wind, -.046, .012), .005, .008, pull, -1, 5)
}

function jacket(m: Mesh, p: Pose, wave: number, gust: number) {
  const { torso: f, waist, neck } = p
  pad(m, waist, p.hips, .225, .157, .162, navy)
  const body = new Panels(m)
  // Long drop tail, cinched lower seam, then a folded bell over the waist.
  const hem = along(waist, f, wave * .35, 0, -.014 - gust)
  body.row(hem, f, -.12, .15, .105, navy, -1, .002, wave)
  body.row(hem, f, -.123, .216, .154, oxblood, -.7, .003, wave)
  body.row(hem, f, -.114, .238, .174, red, -.4, .005, wave)
  body.row(hem, f, -.095, .241, .176, shell, -.15, .005, wave)
  body.row(hem, f, -.063, .249, .188, shell, .22, .008 + wave * .32, -.018)
  body.row(waist, f, -.014, .228, .164, shell, -.15, -.008, .015)
  body.row(waist, f, .043, .231, .174, shell, .23, .009, .022)
  body.row(waist, f, .102, .211, .167, shell, .08, -.005, -.016)
  body.row(waist, f, .169, .213, .169, shell, -.08, .005, -.009)
  // Offset alpine chevron, ice piping running up into the raglan sleeves.
  body.row(waist, f, .238, .221, .177, flame, -.1, .003, 0, .084)
  body.row(waist, f, .272, .228, .181, ice, -.1, .003, 0, .072)
  body.row(waist, f, .283, .229, .181, navy, -.1, .003, 0, .072)
  body.row(waist, f, .42, .239, .172, navy, .09, -.004)
  body.row(waist, f, .478, .223, .153, navy, .46, .004)
  body.row(waist, f, .534, .132, .111, navy, .9)
  const chest = (x: number, y: number, z: number) => along(waist, f, x, y, z)
  const base = along(hem, f, 0, -.104, .179), hip = chest(0, .045, .18), sternum = chest(0, .32, .187)
  m.segment(base, hip, .011, .011, dark)
  m.segment(hip, sternum, .011, .011, dark)
  zip(m, sternum, chest(0, .481, .157), f, mint, wave)
  zip(m, chest(-.128, .222, .145), chest(-.083, .406, .168), f, flame, wave)
  for (const s of sides) zip(m, chest(s * .172, -.026, .117), chest(s * .135, .126, .138), f, navy, wave)

  // Gathered hood laid back on the yoke. Its lip folds over a dark lining.
  const hood = along(neck, f, wave * .4, 0, -.161 - gust * .7)
  const cowl = new Panels(m)
  cowl.row(hood, f, -.201 + wave, .035, .024, oxblood, -1, .003, .008)
  cowl.row(hood, f, -.157 + wave, .116, .068, red, -.68, -.005, .013, .026)
  cowl.row(hood, f, -.128, .145, .079, shell, -.38, .006, -.01, .03)
  cowl.row(hood, f, -.083, .164, .084, flame, .08, -.006, -.01, .021)
  cowl.row(hood, f, -.062, .158, .087, red, .45, -.004, -.01, .018)
  cowl.row(hood, f, -.05, .14, .069, oxblood, .9, -.003)
  cowl.row(hood, f, -.055, .11, .046, dark, 1)
  cowl.row(hood, f, -.089, .064, .021, dark, 1)
  cowl.row(mad(hood, f.f, .05), f, -.113, .047, .016, dark, 1)
  m.loft(neck, f, [[-.123, .143, .152, red], [-.057, .152, .164, shell], [.008, .141, .154, shell],
    [.021, .134, .151, oxblood], [.023, .107, .118, navy]], red, 16)
  m.loft(neck, p.helmet, [[-.066, .096, .107], [.04, .119, .124, navy, .039], [.126, .11, .132, dark, .061]], navy, 14)
}

function trousers(m: Mesh, leg: Leg, wave: number) {
  const { ankle, knee, hip, side } = leg
  const { lower, middle, upper } = jointFrames(ankle, knee, hip)
  const shin = length(sub(knee, ankle)), thigh = length(sub(hip, knee))
  const cloth = new Panels(m)
  cloth.row(ankle, lower, .052, .084, .091, dark, -.6)
  cloth.row(ankle, lower, .068, .099, .105, navy, -.24, .003, wave)
  cloth.row(ankle, lower, .129, .106, .113, pants, -.1, -.004, side * .022)
  cloth.row(ankle, lower, .164, .118, .119, pants, .24, .006 + wave * .2, side * .027)
  cloth.row(ankle, lower, .21, .108, .105, pants, -.06, -.007, -side * .014)
  cloth.row(ankle, lower, .263, .117, .116, pants, .16, .006, -side * .018)
  cloth.row(ankle, lower, shin - .129, .103, .108, fabric, -.08, -.004, side * .014, .024)
  cloth.row(knee, middle, 0, .112, .121, fabric, 0, .003)
  cloth.row(knee, upper, .128, .115, .11, pants, -.12, -.005, -side * .013, -.029)
  cloth.row(knee, upper, .177, .125, .122, pants, .06, .007, side * .021)
  cloth.row(knee, upper, .235, .119, .122, pants, -.19, -.004, -side * .012)
  cloth.row(knee, upper, thigh - .074, .132, .143, pants, .08, .004)
  cloth.row(hip, upper, .018, .114, .118, pants, .42)
  const outer = mul(upper.r, side)
  const pocket = along(knee, upper, side * .12, .26, .012)
  const cargo = { r: mul(upper.f, -side), u: upper.u, f: outer }
  m.loft(pocket, cargo, [[-.083, .056, .013], [-.061, .084, .024], [.051, .08, .022],
    [.061, .079, .024, navy], [.084, .072, .018, slate]], pants, 8)
  m.segment(along(pocket, cargo, -.06, .054, .016), along(pocket, cargo, .065, .054, .016), .005, .005, dark)
}

function sleeve(m: Mesh, leg: Leg, wave: number, pov: boolean) {
  const { shoulder, elbow, hand, side } = leg
  const { lower, middle, upper } = jointFrames(hand, elbow, shoulder)
  const forearm = length(sub(elbow, hand)), arm = length(sub(shoulder, elbow))
  const cloth = new Panels(m)
  // Knit the gauntlet and shell around the very same rings. Two overlapping
  // lofts with different seam rotations cut through one another at the wrist.
  cloth.row(hand, lower, .036, .061, .062, dark, -.42)
  cloth.row(hand, lower, .058, .065, .065, navy, -.16)
  cloth.row(hand, lower, .094, .068, .068, dark, -.12)
  cloth.row(hand, lower, .119, .076, .076, navy, -.18)
  cloth.row(hand, lower, .126, .078, .078, ice, -.13)
  cloth.row(hand, lower, .132, .079, .079, black, -.09)
  cloth.row(hand, lower, .142, .081, .081, shell, -.09)
  cloth.row(hand, lower, .166, .087, .089, shell, .22, .003, side * .008)
  cloth.row(hand, lower, .19, .08, .078, shell, -.12, -.004, side * .011)
  cloth.row(hand, lower, .223, .087, .084, shell, .08, .005 + wave * .22, -side * .012)
  cloth.row(hand, lower, forearm - .087, .086, .082, red, -.08, -.004, side * .012)
  if (pov) {
    // The helmet lens sits between the shoulder caps. End the visible shell
    // at the elbows rather than slicing either upper arm with the near plane.
    cloth.row(elbow, lower, 0, .091, .084, red, .14, .004)
    cloth.row(elbow, lower, .059, .062, .061, red, .8)
    cloth.row(elbow, lower, .079, .006, .006, red, 1)
  } else {
    cloth.row(elbow, middle, 0, .094, .091, red, 0, .004)
    cloth.row(elbow, upper, .093, .089, .087, shell, .08, -.004, side * .012)
    cloth.row(elbow, upper, .136, .093, .092, shell, -.09, .005, -side * .018)
    cloth.row(elbow, upper, .207, .092, .096, flame, -.12, -.004, -side * .024)
    cloth.row(elbow, upper, .232, .096, .097, navy, -.15, -.003, -side * .024)
    cloth.row(elbow, upper, arm - .029, .102, .105, navy, .05, .002)
    cloth.row(shoulder, upper, .018, .096, .098, navy, .34)
    cloth.row(shoulder, upper, .061, .072, .072, navy, .85)
    cloth.row(shoulder, upper, .087, .014, .014, navy, 1.7)
  }
  // Lift-pass zipper on the inward-facing left sleeve, taped seam on the right.
  const inside = { r: mul(lower.r, -1), u: lower.u, f: mul(lower.f, -1) }
  const bottom = along(hand, inside, 0, .156, .088), top = along(hand, inside, 0, .255, .089)
  if (side < 0) zip(m, bottom, top, inside, mint, wave)
  else m.segment(bottom, top, .003, .003, oxblood, -1, 5)
}

function glove(m: Mesh, leg: Leg, p: Pose) {
  const { hand, elbow, side, pole } = leg
  const wrist = bone(hand, elbow, p.helmet.u)
  const at = (x: number, y: number, z: number) => along(hand, wrist, x * side, y, z)
  // Pre-curved mitt, opposed thumb and leather knuckle pad around the grip.
  m.loft(hand, wrist, [[-.081, .021, .018, black, -.021], [-.069, .05, .043, black, -.014],
    [-.036, .061, .064, dark], [.013, .064, .067, navy], [.059, .055, .051, dark],
    [.075, .053, .049, black]], black, 12)
  pad(m, at(-.047, -.004, .015), wrist, .035, .059, .04, slate, 8)
  pad(m, at(.011, -.015, .051), wrist, .045, .055, .018, slate)
  m.box(at(-.011, .083, .064), wrist, .057, .023, .009, black)
  m.box(at(-.024, .083, .07), wrist, .019, .021, .005, mint)

  const shaft = unit(sub(pole, hand)), grip = bone(pole, hand, p.helmet.r)
  m.loft(hand, grip, [[-.125, .014, .014], [-.094, .023, .023], [.076, .018, .018],
    [.094, .022, .022, slate], [.115, .024, .024, mint], [.12, .018, .018, mint], [.122, .003, .003, black]], black, 9)
  m.segment(mad(hand, shaft, .118), mad(pole, shaft, -.49), .009, .008, navy, -2)
  m.segment(mad(pole, shaft, -.49), mad(pole, shaft, -.31), .008, .008, mint, -2)
  m.segment(mad(pole, shaft, -.31), pole, .008, .006, dark, -2)
  m.loft(pole, grip, [[0, .003, .003, steel], [.048, .008, .008], [.069, .013, .013],
    [.077, .049, .049], [.084, .049, .049], [.088, .013, .013], [.106, .009, .009]], navy, 10)
}

function helmet(m: Mesh, p: Pose) {
  const { head, helmet: h } = p
  const at = (x: number, y: number, z: number) => along(head, h, x, y, z)
  m.loft(head, h, [[-.108, .096, .113, black], [-.055, .133, .15, dark], [-.026, .144, .159, navy],
    [.035, .148, .164, navy], [.06, .144, .16], [.106, .119, .14], [.14, .08, .099],
    [.152, .043, .056], [.156, .004, .005]], dark, 20, -2)
  m.loft(head, h, [[-.036, .145, .161], [-.031, .149, .165, ocean], [-.022, .15, .167, white],
    [.01, .152, .169, white], [.016, .151, .168, ice], [.023, .15, .167]], navy, 20)
  m.box(at(0, -.003, -.167), h, .038, .078, .014, dark)
  m.box(at(0, -.014, -.176), h, .024, .013, .005, mint, -2)
  for (const side of sides) {
    pad(m, at(side * .12, -.067, -.01), h, .025, .067, .046, navy, 8)
    m.box(at(side * .15, -.006, .005), h, .012, .054, .032, slate, -2)
    for (const z of sides) {
      m.segment(at(side * .05, .146, z * .025), at(side * .059, .132, z * .087), .01, .007, black, -1, 6)
    }
  }
  // Wrap the double lens around the cheeks, lifting the lower rim at the nose.
  for (const rim of [true, false]) {
    const color = rim ? black : amber, kind = rim ? -1 : -3
    for (let i = -6; i <= 6; i++) {
      const t = i / 6, t2 = t * t, x = t * (rim ? .142 : .136)
      const z = (rim ? .191 : .197) - t2 * .111
      const low = (rim ? -.086 : -.078) + .022 * t2 + (i === 0 ? .024 : 0)
      const high = (rim ? .043 : .036) - t2 * .019
      const offset = m.count
      for (let j = 0; j <= 4; j++) {
        const q = j / 4
        const normal = unit(along(v(), h, 1.56 * t, .62 * q - .31, 1))
        m.vertex(at(x, low + (high - low) * q, z + .035 * q * (1 - q)), normal, color, kind)
        if (i > -6 && j) m.quad(offset + j - 6, offset + j - 1, offset + j, offset + j - 5)
      }
    }
  }
}

function ski(m: Mesh, leg: Leg, s: State, c: Settings, t: Terrain) {
  const loose = s.loose[leg.side < 0 ? 0 : 1]
  const board = loose ? { ...leg, frame: loose.frame, foot: loose.p } : leg
  const f = board.frame, left = mul(f.r, -1), back = mul(f.f, -1)
  let a = board.foot, b = a, lowA = a, lowB = a, deck = mint
  for (let i = 0; i <= 24; i++) {
    const u = i / 12 - 1, p = skiPoint(board, s, c, t, u)
    const half = .5 * (c.ski.waist + .032 * u * u) * (i === 0 || i === 24 ? .62 : 1)
    const l = along(p, f, -half, .019, 0), r = along(p, f, half, .019, 0)
    const bottomL = mad(l, f.u, -.025), bottomR = mad(r, f.u, -.025)
    if (i === 0) m.face(l, r, bottomR, bottomL, dark, -2, back)
    else {
      // Paint each span independently. Diagonal cuts stay on the very same
      // plane as the deck, including when the shovel flexes off the snow.
      const n = unit(cross(sub(l, a), f.r))
      const next = i <= 2 ? mint : i <= 4 ? ocean : i <= 15 ? navy : i <= 19 ? mint : i <= 21 ? white : i <= 23 ? shell : navy
      if (next !== deck) {
        const cut = leg.side * .43, lMid = blend(a, l, .5 + cut), rMid = blend(b, r, .5 - cut)
        m.face(a, lMid, rMid, b, deck, -2, n)
        m.face(lMid, l, r, rMid, next, -2, n)
        deck = next
      } else m.face(a, l, r, b, deck, -2, n)
      m.face(lowA, lowB, bottomR, bottomL, i < 4 || i > 20 ? mint : i < 7 ? white : red, -2, mul(n, -1))
      m.face(a, lowA, bottomL, l, flame, -2, left)
      m.face(b, r, bottomR, lowB, steel, -2, f.r)
      if (i === 24) m.face(l, bottomL, bottomR, r, navy, -2, f.f)
    }
    a = l; b = r; lowA = bottomL; lowB = bottomR
  }
  // Heel tower and toe wings stay with the released ski; boots stay on the feet.
  const mount = (x: number, y: number, z: number) => along(board.foot, f, x, y, z)
  m.box(mount(0, .032, 0), f, .095, .026, .439, black)
  m.box(mount(0, .061, -.185), f, .103, .041, .096, slate, -2)
  m.box(mount(0, .094, -.167), f, .109, .047, .065, dark, -2)
  m.box(mount(0, .104, -.207), f, .065, .024, .043, mint, -2)
  m.loft(mount(0, .044, .18), f, [[0, .057, .049], [.028, .064, .054, slate], [.055, .048, .046, white],
    [.068, .035, .034, white], [.071, .01, .01, navy]], navy, 8, -2)
  for (const side of sides) {
    m.box(mount(side * .051, .077, .148), f, .018, .044, .052, navy, -2)
    m.segment(mount(side * .048, .058, -.161), mount(side * .062, .029, -.246), .005, .006, steel, -2)
  }
  const { foot, frame, ankle, knee } = leg
  m.box(along(foot, frame, 0, .057, 0), frame, .113, .024, .298, black)
  m.loft(foot, frame, [[.066, .062, .147], [.087, .065, .151], [.119, .066, .14, white],
    [.148, .064, .104, white, -.018], [.169, .053, .072, slate, -.037]], white, 12, -2)
  m.loft(ankle, bone(ankle, knee, frame.f), [[-.051, .062, .075], [.017, .071, .082],
    [.043, .073, .083, ocean], [.064, .077, .084, white], [.121, .073, .081]], white, 10, -2)
  for (const z of [.016, .074]) m.box(along(foot, frame, 0, .139 - z * .27, z), frame, .128, .018, .015, slate, -2)
}

export function drawRider(m: Mesh, p: Pose, s: State, c: Settings, t: Terrain, pov: boolean) {
  const time = s.tick * DT, pressure = clamp(s.speed / 29)
  const wave = pressure * (.013 * Math.sin(time * 31) + .006 * Math.sin(time * 53))
  const gust = pressure * (.018 + .008 * Math.sin(time * 19)) * clamp(dot(s.course, p.torso.f), -1, 1)
  for (const leg of p.legs) {
    ski(m, leg, s, c, t)
    trousers(m, leg, wave * leg.side)
    sleeve(m, leg, wave * leg.side, pov)
    glove(m, leg, p)
  }
  if (pov) return
  jacket(m, p, wave, gust)
  helmet(m, p)
}
