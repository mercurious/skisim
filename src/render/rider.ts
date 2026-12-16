import type { Settings } from '../config.ts'
import { along, clamp, length, mad, mul, sub, unit, type Vec } from '../math.ts'
import { bone, skiPoint, type Leg, type Pose } from '../pose.ts'
import type { State } from '../sim.ts'
import type { Terrain } from '../terrain.ts'
import { paint, type Mesh } from './mesh.ts'

const shell = paint(0xf14319), red = paint(0xd72e17), top = paint(0xff6020), cuff = paint(0x912717)
const navy = paint(0x172231), dark = paint(0x101923), black = paint(0x0b111c), seam = paint(0x313b45)
const pants = paint(0x273346), fabric = paint(0x35455b), steel = paint(0x737c80), white = paint(0xe9ece1)
const amber = paint(0xff910e), gold = paint(0xffc02d), mint = paint(0x61ebcf), rubber = paint(0x252732)

function ski(m: Mesh, leg: Leg, s: State, c: Settings, t: Terrain) {
  const loose = s.loose[leg.side < 0 ? 0 : 1]
  const board = loose ? { ...leg, frame: loose.frame, foot: loose.p } : leg
  const f = board.frame
  let previous = 0
  for (let i = 0; i <= 24; i++) {
    const u = i / 12 - 1
    const p = skiPoint(board, s, c, t, u)
    const half = .5 * (c.ski.waist + .032 * u * u) * (i === 0 || i === 24 ? .62 : 1)
    const color = i <= 2 ? mint : i === 19 ? white : i === 20 ? navy : i >= 21 ? gold : i >= 15 ? mint : dark
    const id = m.count
    for (const sign of [-1, 1]) {
      m.vertex(along(p, f, half * sign, .019, 0), f.u, color, -2)
      m.vertex(along(p, f, half * sign, -.006, 0), mul(f.u, -1), sign < 0 ? red : top, -2)
    }
    if (i) {
      m.quad(previous, id, id + 2, previous + 2)
      m.quad(previous + 1, id + 1, id + 3, previous + 3)
      for (const j of [0, 2]) m.quad(previous + j, id + j, id + j + 1, previous + j + 1)
    }
    previous = id
  }
  m.box(along(board.foot, f, 0, .041, 0), f, .094, .037, .428, dark)
  m.box(along(board.foot, f, 0, .075, -.18), f, .111, .095, .084, steel, -2)
  m.box(along(board.foot, f, 0, .076, .176), f, .116, .071, .085, amber, -2)
  const { foot, frame } = leg
  m.box(along(foot, frame, 0, .094, 0), frame, .117, .077, .29, navy)
  m.ball(along(foot, frame, 0, .135, .038), frame, .065, .078, .119, white, -2)
  const cuffFrame = bone(leg.ankle, leg.knee, frame.f)
  m.loft(leg.ankle, cuffFrame, [[-.045, .064, .07], [.057, .073, .083], [.083, .075, .08, amber], [.156, .073, .082, white]], white, 9, -2)
}
function garment(m: Mesh, a: Vec, b: Vec, forward: Vec, radius: number, color: Vec, trim: Vec, wind: number) {
  const len = length(sub(b, a)), frame = bone(a, b, forward)
  const r = radius
  m.loft(a, frame, [[-.052, .61 * r, .71 * r], [0, r, .94 * r], [.26 * len, 1.035 * r, 1.06 * r],
    [.54 * len, r * .94, r * .94], [.62 * len, r * 1.04, r], [.78 * len, .91 * r, 1.05 * r],
    [.91 * len, .95 * r, .96 * r, trim], [len, .9 * r, .9 * r, trim], [len + .032, .54 * r, .56 * r, trim]], color, 10, -1, wind)
}
export function drawRider(m: Mesh, p: Pose, s: State, c: Settings, t: Terrain, pov: boolean) {
  const wind = clamp(s.speed * .003, .023, .10)
  const { torso: f, waist, head, helmet: h, neck } = p
  for (const leg of p.legs) {
    ski(m, leg, s, c, t)
    const { ankle, knee, hip, shoulder, elbow, hand, pole } = leg
    garment(m, hip, knee, f.f, .123, pants, fabric, wind)
    garment(m, knee, mad(ankle, unit(sub(knee, ankle)), .112), f.f, .115, fabric, navy, wind)
    m.ball(knee, p.hips, .107, .105, .125, pants)
    garment(m, shoulder, elbow, f.f, .094, shell, red, wind)
    garment(m, elbow, hand, f.f, .087, shell, cuff, wind)
    m.ball(shoulder, f, .106, .105, .11, top)
    m.ball(elbow, f, .097, .099, .097, red)
    m.ball(hand, h, .068, .088, .086, dark)
    m.ball(along(hand, h, -.04 * leg.side, .018, .035), h, .047, .058, .052, rubber)
    const shaft = unit(sub(pole, hand)), end = mad(hand, shaft, -.13)
    m.segment(hand, pole, .009, .0065, navy, -2)
    m.segment(end, mad(hand, shaft, .113), .018, .016, black)
    m.segment(end, mad(end, shaft, .03), .021, .023, mint)
    m.segment(mad(pole, shaft, -.5), mad(pole, shaft, -.31), .0095, .009, gold)
    m.segment(mad(pole, shaft, -.067), mad(pole, shaft, -.084), .044, .042, navy)
  }
  if (pov) return
  m.ball(waist, p.hips, .23, .169, .176, navy)
  m.loft(waist, f, [[-.128, .214, .172, cuff], [-.094, .244, .189, red], [-.03, .241, .186], [.04, .221, .179],
    [.109, .224, .19], [.187, .208, .181], [.289, .228, .176], [.365, .241, .185], [.445, .256, .171, top],
    [.493, .22, .153, top], [.547, .132, .127, red]], shell, 16, -1, wind * .69)
  // Hood, storm collar, back yoke and one sleeve's lift-pass pocket.
  m.loft(neck, f, [[-.207, .087, .057, red, -.16], [-.159, .155, .097, cuff, -.151],
    [-.093, .19, .11, red, -.13], [-.037, .174, .108, top, -.106], [.03, .138, .083, shell, -.079]], red, 14, -1, wind)
  m.ball(neck, f, .153, .116, .154, red)
  m.ball(along(neck, h, 0, .05, .033), h, .118, .107, .128, navy)
  m.loft(head, h, [[-.109, .099, .113, black], [-.044, .143, .155, navy], [-.028, .147, .16, seam],
    [.024, .15, .161, navy], [.046, .149, .159, navy], [.089, .134, .148], [.125, .10, .113], [.151, .049, .062], [.156, 0, 0]], dark, 16, -2)
  m.loft(head, h, [[-.032, .151, .166], [-.022, .153, .166, white], [.013, .153, .167, white], [.022, .15, .166]], rubber, 16)
  m.ball(along(head, h, 0, -.02, .12), h, .144, .074, .065, black)
  m.ball(along(head, h, 0, -.02, .131), h, .137, .065, .063, amber, -3)
  for (const side of [-1, 1]) {
    m.ball(along(head, h, side * .125, -.064, -.008), h, .023, .069, .047, rubber)
    m.segment(along(head, h, side * .051, .139, -.039), along(head, h, side * .049, .147, .043), .008, .009, black)
  }
}
