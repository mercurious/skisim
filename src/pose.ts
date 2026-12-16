import { DT, type Settings } from './config.ts';
import { add, along, basis, blend, clamp, cross, dot, length, mad, mix, mul, smooth, sub, turn, unit, v, type Basis, type Vec } from './math.ts';
import { base, skiFrame, type State } from './sim.ts';
import { sample, type Terrain } from './terrain.ts';

export interface Leg {
  side: number, foot: Vec, frame: Basis, ankle: Vec, knee: Vec, hip: Vec, shoulder: Vec, elbow: Vec, hand: Vec, pole: Vec, load: number
}
export interface Pose {
  legs: Leg[], head: Vec, helmet: Basis, waist: Vec, torso: Basis, neck: Vec, hips: Basis
}
// Two links meet on a circle. The projected pole vector picks the anatomical side.
function joint(a: Vec, b: Vec, pole: Vec, upper: number, lower: number) {
  const line = sub(b, a), d = Math.max(.01, length(line)), axis = mul(line, 1 / d)
  const dir = unit(mad(pole, axis, -dot(pole, axis)))
  const x = clamp((upper * upper + d * d - lower * lower) / (2 * d), 0, d)
  return mad(mad(a, axis, x), dir, Math.sqrt(Math.max(.001, upper * upper - x * x)))
}
export function footFrame(s: State, c: Settings, t: Terrain, side: number, frame = s.frame) {
  const k = c.ski, air = s.mode === 'air'
  const edge = (side < 0 ? s.leftEdge : s.rightEdge) * (s.switch ? -1 : 1)
  const stance = k.stance * (1 + .17 * Math.abs(s.lean))
  const foot = along(base(s), frame, side * .5 * stance, 0, side * s.lean * .077)
  if (air || s.mode === 'crash') {
    const grab = Math.max(s.grabL, s.grabR)
    const fold = Math.max(s.flex, grab, s.mode === 'crash' ? .72 : 0)
    const p = along(s.p, frame, side * stance * (.47 - .17 * fold), -.99 + .52 * fold + .084 * grab, .26 * fold)
    const ease = air ? smooth(0, .15, s.air) * (s.normalSpeed < 0 ? smooth(.02, .88, s.height - c.body.height) : 1) : 1
    const free = along(s.p, frame, side * stance * .5, 0, 0)
    free.y -= c.body.height - .15 * fold
    return { foot: blend(free, p, ease), frame: turn(frame, frame.r, .19 * fold * ease) }
  }
  const ground = sample(t, foot.x, foot.z)
  const flat = basis(ground.n, frame.f)
  const tip = s.wheelie * .27 * (s.switch ? -1 : 1)
  const ski = skiFrame(turn(flat, flat.r, tip), edge)
  const pivot = k.length * .38 * Math.sign(tip) * smooth(.002, .09, Math.abs(tip))
  const low = along(v(), ski, Math.sign(edge) * .5 * k.waist, -.006, pivot)
  foot.y = t.height(foot.x + low.x, foot.z + low.z) - s.sink - low.y + .002
  return { foot, frame: ski }
}
export function pose(s: State, c: Settings, t: Terrain): Pose {
  const air = s.mode === 'air', backwards = s.switch ? -1 : 1
  const grab = Math.max(s.grabL, s.grabR)
  const crash = s.mode === 'crash' ? 1 - smooth(c.flight.recovery - .43, c.flight.recovery, s.crash) : 0
  const frame = s.frame, flex = Math.max(s.flex, grab, crash * .74)
  const balance = clamp(s.lean * backwards, -1.05, 1.05)
  const bodyLean = balance * .74
  const hips = turn(frame, frame.f, -bodyLean * .34)
  const travel = mul(s.course, backwards)
  const quiet = air ? s.rigid : basis(frame.u, unit(blend(frame.f, travel, .39 * (1 - crash))))
  const incline = turn(quiet, quiet.f, -bodyLean * .46)
  const wound = turn(incline, incline.u, .42 * s.twist)
  const pitch = .26 + .49 * flex + .115 * s.fore + .18 * s.pitch + .12 * clamp(s.load - 1) + .43 * grab - .54 * crash
  const torso = turn(wound, wound.r, pitch)
  const drop = .16 * Math.max(0, 1 - Math.cos(balance)) + .047 * clamp(s.load - 1) + .08 * s.thump
  const h = clamp(.905 + (s.height - c.body.height) * .81 - drop, .405, .985)
  const standing = along(base(s), frame, .62 * Math.sin(bodyLean), h, -.096 - flex * .17 + s.fore * .14)
  const waist = air ? mad(s.p, frame.u, -.105) : blend(standing, mad(s.p, frame.f, -.18), crash)
  const neck = mad(waist, torso.u, .551)
  const helmet = turn(turn(quiet, quiet.f, -bodyLean * .27), quiet.r, .08 + .14 * flex)
  const head = along(neck, helmet, 0, .138, .055)
  const legs: Leg[] = []
  for (const side of [-1, 1]) {
    const load = side < 0 ? s.leftLoad : s.rightLoad
    const { foot, frame: ski } = footFrame(s, c, t, side, frame)
    const ankle = along(foot, ski, 0, .137, -.038)
    const hip = mad(waist, hips.r, side * .112)
    const kneePole = add(frame.f, mul(frame.r, .43 * Math.sin(balance) + side * .09))
    const knee = joint(hip, ankle, kneePole, .451, .457)
    const shoulder = along(neck, torso, side * .202, -.098, 0)
    const plant = clamp(s.plant * side) * (air ? 0 : 1)
    const open = along(shoulder, quiet, side * (.257 - flex * .17 + (air ? .17 * (1 - flex) : 0)), -.33 - plant * .1 + flex * .15, .403 + plant * .112 + .036 * Math.sin(s.tick * DT * 6 + side))
    const hold = side < 0 ? s.grabL : s.grabR
    const hand = blend(open, along(foot, ski, side * .052, .035, .22 + .31 * s.reach), smooth(0, 1, hold))
    if (crash && s.crash < .4) hand.y = mix(hand.y, t.height(hand.x, hand.z) + .035, smooth(.05, .23, s.crash))
    const elbow = joint(shoulder, hand, along(v(), quiet, side * .51, -.48, -1), .328, .347)
    const trailing = unit(along(v(), quiet, side * .11, -.62 - plant * .49, -.82 + plant * .84))
    const pole = mad(hand, trailing, 1.105)
    if (!air) pole.y = Math.max(t.height(pole.x, pole.z) - .026, pole.y)
    legs.push({ side, frame: ski, foot, ankle, knee, hip, shoulder, elbow, hand, pole, load })
  }
  return { legs, head, helmet, waist, torso, neck, hips }
}

export function bone(a: Vec, b: Vec, front: Vec) {
  const u = unit(sub(b, a)), r = unit(cross(u, front))
  return { r, u, f: cross(r, u) }
}
export function skiPoint(leg: Leg, s: State, c: Settings, t: Terrain, u: number) {
  const k = c.ski, offset = u * k.length * .5
  const curve = Math.sign(s.edge) * Math.min(1, leg.load) * offset * offset / (2 * k.sidecut * Math.cos(s.edge))
  const rocker = Math.max(0, (Math.abs(u) - .71) / .29) ** 2 * (u > 0 ? .113 : .075)
  const bend = s.bend * clamp(leg.load) * u * u
  const p = along(leg.foot, leg.frame, curve, rocker + bend, offset)
  if (s.mode === 'snow' && Math.abs(s.wheelie) < .01 && u !== 0) {
    const half = .5 * (k.waist + .032 * u * u)
    const offset = along(v(), leg.frame, Math.sign(s.edge) * (s.switch ? -half : half), -.006, 0)
    const floor = t.height(p.x + offset.x, p.z + offset.z) - s.sink - offset.y + .002
    p.y = mix(p.y, floor + rocker, .95)
  }
  return p
}
