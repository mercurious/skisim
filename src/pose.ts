import { DT, type Settings } from './config.ts';
import { DEG, add, along, basis, blend, clamp, cross, dot, length, mad, mix, mul, smooth, sub, turn, unit, v, type Basis, type Vec } from './math.ts';
import { collapse, freeBoot } from './flight.ts'
import { base, skiFrame, type State } from './sim.ts';
import { sample, type Terrain } from './terrain.ts';
import { deckNormal, floorAt } from './works.ts'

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
// Ease between the vertical support datum and the free COM frame. Switching
// origins at liftoff otherwise moves the pelvis half a metre on a steep lip.
function airborne(s: State, c: Settings) {
  const approach = (s.height - c.body.height) * s.normal.y / Math.max(.08, -s.normalSpeed)
  return smooth(0, .20, s.air) * smooth(.0, .24, approach)
}
// A pressed ski, or one bridging a lip, can touch anywhere from the
// running length into the rocker. Find the supporting section of the actual
// bent board rather than constraining two nominal points beyond the bindings.
function seatBoard(foot: Vec, frame: Basis, side: number, s: State, c: Settings, t: Terrain, free: boolean) {
  const board = { foot, frame, load: side < 0 ? s.leftLoad : s.rightLoad }
  let rise = free ? 0 : -Infinity
  for (let i = -12; i <= 12; i++) {
    const u = i / 12, p = skiPoint(board, s, c, t, u)
    const half = .5 * (c.ski.waist + .032 * u * u) * (Math.abs(i) === 12 ? .62 : 1)
    for (let sign = -1; sign <= 1; sign += 2) {
      const edge = along(p, frame, sign * half, -.006, 0)
      rise = Math.max(rise, floorAt(t, edge.x, edge.z, s.platform) - s.sink + .002 - edge.y)
    }
  }
  foot.y += rise
}
export function footFrame(s: State, c: Settings, t: Terrain, side: number) {
  const k = c.ski, air = s.mode === 'air', frame = s.frame
  const edge = (side < 0 ? s.leftEdge : s.rightEdge) * (s.switch ? -1 : 1)
  const stance = k.stance * (1 + .17 * Math.abs(s.lean))
  // The pressure centre runs along the ski. Sweep the bindings around
  // that point during a butter, not the shovel around a fixed boot.
  const shift = s.wheelie * k.pressPoint * k.length
  const foot = along(base(s), frame, side * .5 * stance, 0, side * s.lean * .077 - shift)
  // As reaction disappears the feet leave along the last supported plane.
  // Sampling the falling back of the lip here would pull the bindings through it.
  const floating = s.pressure === 0 && s.height > c.body.height && s.normalSpeed > .1
  if (air || floating || s.mode === 'crash') {
    const grab = Math.max(s.grabL, s.grabR)
    const crash = collapse(s, c)
    const fold = Math.max(s.flex, grab, crash * .72)
    const p = freeBoot(s, c, side, stance, fold, grab)
    const ease = air ? airborne(s, c) : crash
    const press = shift * (1 - smooth(0, .16, s.air))
    const free = along(s.p, frame, side * stance * .5, 0, -press)
    free.y -= Math.min(s.height, c.body.height - .15 * fold)
    const center = blend(free, p, ease)
    const ski = turn(frame, frame.r, .19 * fold * ease + s.wheelie * k.pressAngle * DEG * (1 - ease))
    if (floating || (air && s.air < .14)) seatBoard(center, ski, side, s, c, t, true)
    return { foot: center, frame: ski }
  }
  const n = s.platform < 0 ? sample(t, foot.x, foot.z).n : deckNormal(t.works!.decks[s.platform], foot.x)
  const flat = basis(n, frame.f)
  const tip = s.wheelie * k.pressAngle * DEG
  const ski = skiFrame(turn(flat, flat.r, tip), edge)
  if (Math.abs(s.wheelie) >= .01) {
    seatBoard(foot, ski, side, s, c, t, false)
    return { foot, frame: ski }
  }
  // A cross-slope break can run between the two edges. Seat against the higher
  // support constraint even when that is not the nominal downhill edge.
  const left = along(v(), ski, -.5 * k.waist, -.006, 0)
  const right = along(v(), ski, .5 * k.waist, -.006, 0)
  foot.y = Math.max(floorAt(t, foot.x + left.x, foot.z + left.z, s.platform) - left.y,
    floorAt(t, foot.x + right.x, foot.z + right.z, s.platform) - right.y) - s.sink + .002
  return { foot, frame: ski }
}
export function pose(s: State, c: Settings, t: Terrain): Pose {
  const air = s.mode === 'air', backwards = s.switch ? -1 : 1
  const grab = Math.max(s.grabL, s.grabR)
  const crash = collapse(s, c)
  const frame = s.spine, flex = Math.max(s.flex, grab, crash * .74)
  const free = air ? airborne(s, c) : 0
  const balance = clamp(s.lean * backwards, -1.05, 1.05)
  const bodyLean = balance * .74
  const hips = turn(frame, frame.f, -bodyLean * .34)
  const travel = mul(s.course, backwards)
  const fall = unit(v(s.normal.x, s.normal.y - 1 / s.normal.y, s.normal.z), travel)
  const down = dot(travel, fall) * backwards
  const lead = smooth(.06, .48, Math.hypot(s.normal.z, s.normal.x)) * smooth(.16, .72, down)
  const counter = blend(travel, mul(fall, backwards), .62 * lead)
  const absorb = s.impactTick < 0 ? 1 : smooth(0, .075, (s.tick - s.impactTick) * DT)
  const weight = .54 * (1 - crash) * absorb * smooth(-.15, .52, dot(frame.f, travel)) * smooth(.81, .16, Math.abs(s.wheelie))
  const quiet = air ? basis(unit(blend(frame.u, s.rigid.u, free)), blend(frame.f, s.rigid.f, free))
    : basis(frame.u, unit(blend(frame.f, counter, weight)))
  const glance = c.response.switchLook * DEG * s.glance * (1 - crash)
  const incline = turn(quiet, quiet.f, -bodyLean * .46)
  const wound = turn(incline, incline.u, .42 * s.twist + .31 * glance)
  const pitch = .26 + .49 * flex + .115 * s.fore + .18 * s.pitch + .12 * clamp(s.bodyLoad - 1) + .43 * grab - .54 * crash
  const torso = turn(wound, wound.r, pitch)
  const drop = .16 * Math.max(0, 1 - Math.cos(balance)) + absorb * (.047 * clamp(s.bodyLoad - 1) + .054 * s.thump)
  const h = clamp(.905 + (s.height - c.body.height) * .81 - drop, .405, .985)
  const origin = air ? v(s.p.x, s.p.y - Math.min(s.height, c.body.height + c.body.extension), s.p.z) : base(s)
  const shift = s.wheelie * c.ski.pressPoint * c.ski.length
  const standing = along(origin, frame, .62 * Math.sin(bodyLean), h, -.096 - flex * .17 + s.fore * .14 - .52 * shift)
  const waist = air ? blend(standing, mad(s.p, frame.u, -.105), free) : blend(standing, mad(s.p, frame.f, -.18), crash)
  const neck = mad(waist, torso.u, .551)
  const leveled = turn(turn(quiet, quiet.f, -bodyLean * .27), quiet.r, .08 + .14 * flex)
  const helmet = glance ? turn(leveled, leveled.u, glance) : leveled
  const head = along(neck, helmet, 0, .138, .055)
  const legs: Leg[] = []
  for (const side of [-1, 1]) {
    const load = side < 0 ? s.leftLoad : s.rightLoad
    const { foot, frame: ski } = footFrame(s, c, t, side)
    const ankle = along(foot, ski, 0, .137, -.038)
    const hip = mad(waist, hips.r, side * .112)
    const kneePole = add(frame.f, mul(frame.r, .43 * Math.sin(balance) + side * .09))
    const knee = joint(hip, ankle, kneePole, .451, .457)
    const shoulder = along(neck, torso, side * .202, -.098, 0)
    const swing = clamp(s.plant * side)
    const plant = 2.59 * swing * (1 - swing * swing) * (1 - free)
    const open = along(shoulder, quiet, side * (.257 - flex * .17 + free * .17 * (1 - flex)), -.33 - plant * .1 + flex * .15, .403 + plant * .112 + .036 * Math.sin(s.tick * DT * 6 + side))
    const hold = side < 0 ? s.grabL : s.grabR
    let hand = blend(open, along(foot, ski, side * .052, .035, .22 + .31 * s.reach), smooth(0, 1, hold))
    if (crash && s.crash < .4) hand.y = mix(hand.y, t.height(hand.x, hand.z) + .035, smooth(.05, .23, s.crash))
    const arm = sub(hand, shoulder)
    if (length(arm) > .691) hand = mad(shoulder, unit(arm), .691)
    const elbow = joint(shoulder, hand, along(v(), quiet, side * .51, -.48, -1), .337, .366)
    const trailing = unit(along(v(), quiet, side * (.42 - .29 * plant), -.85 - plant * .26, -.41 - .21 * flex + plant * .56))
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
export function skiPoint(leg: Pick<Leg, 'foot' | 'frame' | 'load'>, s: State, c: Settings, t: Terrain, u: number) {
  const k = c.ski, offset = u * k.length * .5
  const curve = (s.switch ? -1 : 1) * Math.sign(s.edge) * Math.min(1, leg.load) * offset * offset / (2 * k.sidecut * Math.cos(s.edge))
  const rocker = Math.max(0, (Math.abs(u) - .71) / .29) ** 2 * (u > 0 ? .113 : .075)
  const bend = s.bend * clamp(leg.load) * u * u
  const p = along(leg.foot, leg.frame, curve, rocker + bend, offset)
  if (s.mode === 'snow' && s.pressure >= .025 && Math.abs(s.wheelie) < .01 && u !== 0) {
    // Either edge can meet the uphill side of a pillow. Snow can bend a
    // shovel up but the back of a cliff cannot pull a projecting tip down.
    const half = .5 * (k.waist + .032 * u * u) * (Math.abs(u) === 1 ? .62 : 1)
    const { r, u: up } = leg.frame
    const x = p.x - .006 * up.x, z = p.z - .006 * up.z
    const left = floorAt(t, x - half * r.x, z - half * r.z, s.platform) + half * r.y
    const right = floorAt(t, x + half * r.x, z + half * r.z, s.platform) - half * r.y
    const floor = Math.max(left, right) + .006 * up.y - s.sink + .002
    const relaxed = p.y - Math.min(.075, .012 + s.bend * 2)
    p.y = Math.max(floor, mix(p.y, Math.max(relaxed, floor + rocker), .95))
  }
  return p
}
