import { DT, type Settings } from './config.ts'
import type { Intent } from './control.ts'
import { DEG, UP, add, along, approach, basis, blend, clamp, cross, decay, dot, length, local, mad, mix, mul, plane, smooth, sub, turn, unit, v, type Basis, type Vec } from './math.ts'
import type { State } from './sim.ts'
import { sample, support, type Ground, type Terrain } from './terrain.ts'

export interface Detached {
  p: Vec, vel: Vec, frame: Basis, spin: number
}
export interface Flight {
  contact: Basis, rigid: Basis, set: Vec, momentum: Vec, trim: Vec, omega: Vec
  twistRate: number, pitchRate: number, lipRate: number, grabL: number, grabR: number, reach: number
  soak: number, landing: 'none' | 'clean' | 'heavy' | 'crash', error: number, rawError: number
  transverse: number, axial: number, tumble: Vec, loose: Detached[], rotations: Vec
}
export function atRest(frame: Basis, c: Settings): Flight {
  return {
    contact: frame, rigid: frame, set: v(), momentum: v(), trim: v(), omega: v(),
    twistRate: 0, pitchRate: 0, lipRate: 0, grabL: 0, grabR: 0, reach: 0,
    soak: 0, landing: 'none', error: 0, rawError: 0,
    transverse: c.flight.pitchInertia, axial: c.flight.yawInertia, tumble: v(), loose: [], rotations: v(),
  }
}

// Only contact can change the whole-body angular momentum. A damped moment
// balance over the last fraction of a second replaces a commanded trick rate.
export function torque(s: State, c: Settings, travel: Vec) {
  if (s.pressure < .025) return
  const { flight: a, body: b, rotation: r } = c
  const G = s.pressure * b.gravity
  const sign = s.switch ? -1 : 1
  const lip = Math.asin(clamp(dot(sub(s.normal, s.contact.u), travel), -.8, .8)) / DT
  s.lipRate = approach(s.lipRate, clamp(lip, -r.lipLimit, r.lipLimit), DT, r.lipLag)
  const ramp = clamp(travel.y, -.13, .65)
  const arm = a.lever * s.fore + a.throwLever * (s.pitch + r.throwLead * clamp(s.pitchRate, -6, 6))
  // On an upturned wall the skier needs to reach farther over the shovels.
  // This is a lever arm in metres, effective only while the snow pushes back.
  const centering = sign * b.reflex * (a.centering + a.rampBalance * ramp + a.wallBalance * smooth(.43, .73, travel.y))
  const push = 1 + Math.min(r.pushLimit, s.stroke * r.pushGain)
  const moment = b.mass * G * a.torqueMemory
  const flip = (arm * push + centering) * moment + sign * a.pitchInertia * s.lipRate * a.transition
  const turnRate = s.lateral / Math.max(2, s.speed)
  const grip = clamp(c[s.snow].grip * r.edgeCouple) * clamp(s.pressure * r.pressureCouple) * (1 - r.slipLoss * s.yield)
  const shoulder = a.yawInertia * grip * (a.shoulderTransfer * s.twistRate + r.windMoment * s.twist)
  const roll = -a.pitchInertia * a.rollTransfer * sign * (s.lean * r.leanRoll + s.twist * arm * r.windRoll + r.edgeRoll * s.edge)
  // An upright shoulder wind applies a vertical couple, not necessarily a
  // couple normal to the transition. Resolve it in the current ski frame.
  const rate = decay(DT, a.torqueMemory), unwind = decay(DT, a.torqueMemory * r.unwindTime)
  const torso = unit(blend(s.normal, UP, b.reflex))
  const spin = a.yawInertia * a.carveTransfer * turnRate + shoulder * dot(torso, s.frame.u)
  s.set = v(mix(s.set.x, flip + shoulder * dot(torso, s.frame.r), rate),
    mix(s.set.y, spin, unwind), mix(s.set.z, roll + shoulder * dot(torso, s.frame.f), unwind))
  s.contact = s.frame
}

export function lift(s: State) {
  s.mode = 'air'
  s.air = 0
  s.frame = s.rigid = s.contact
  s.momentum = local(s.rigid, s.set.x, s.set.y, s.set.z)
  s.rotations = v(); s.trim = v(); s.soak = 0
  s.leftLoad = s.rightLoad = s.load = s.pressure = s.lateral = 0
  s.chatter = s.yield = s.slip = 0
}

export function freeFall(s: State, c: Settings, input: Intent) {
  const a = c.flight, g = c.body.gravity, r = c.rotation
  s.air += DT
  s.p = mad(s.p, s.vel, DT)
  s.p.y -= .5 * g * DT * DT
  s.vel = v(s.vel.x, s.vel.y - g * DT, s.vel.z)
  s.lean = approach(s.lean, 0, DT, r.leanRelease)
  s.wheelie = approach(s.wheelie, 0, DT, c.ski.pressTime)
  const speed = DT / a.grabReach
  s.grabL += clamp(input.left - s.grabL, -speed, speed)
  s.grabR += clamp(input.right - s.grabR, -speed, speed)
  const grab = Math.max(s.grabL, s.grabR)
  if (grab < .91) s.reach = approach(s.reach, input.pitch, DT, r.reachLag)
  const fold = Math.max(s.flex, r.grabFold * grab)
  const arms = clamp(r.tuckPull * s.flex + r.armPull * Math.abs(s.twist) + r.grabPull * grab)
  s.transverse = mix(a.pitchInertia, a.pitchInertia / a.flipRatio, fold)
  s.axial = mix(a.yawInertia, a.yawInertia / a.spinRatio, arms)

  // Symmetric top: exact precession about the fixed world L, then proper spin
  // about the new body axis. Shape alters I, never L or translational velocity.
  const L = s.momentum, amount = length(L)
  const proper = dot(L, s.rigid.u) * (1 / s.axial - 1 / s.transverse)
  if (amount > 1e-9) {
    const axis = mul(L, 1 / amount)
    const body = turn(s.rigid, axis, amount / s.transverse * DT)
    s.rigid = turn(body, body.u, proper * DT)
    s.omega = mad(mul(L, 1 / s.transverse), s.rigid.u, proper)
    s.rotations = mad(s.rotations, v(dot(s.omega, s.contact.r), dot(s.omega, s.contact.u), dot(s.omega, s.contact.f)), DT)
  }
}
function facing(b: Basis, normal: Vec, course: Vec) {
  const backwards = dot(b.f, course) < 0
  const target = basis(normal, backwards ? mul(course, -1) : course)
  const cosine = (dot(b.u, target.u) + dot(b.f, target.f) + dot(b.r, target.r) - 1) * .5
  return { backwards, target, angle: Math.acos(clamp(cosine, -1, 1)) }
}
export function spot(s: State, c: Settings) {
  const a = c.flight, r = c.rotation
  const closing = -s.normalSpeed
  const left = (s.height - c.body.height) * s.normal.y / Math.max(.05, closing)
  const air = smooth(0, r.trimOnset, s.air)
  const opening = smooth(.83, .19, Math.max(s.flex, s.grabL, s.grabR))
  const see = smooth(a.spotWindow, 0, left) * smooth(.05, 1.25, closing) * c.body.reflex * opening
  let correction = local(s.rigid, r.pitchTrim * s.pitch, -r.twistTrim * s.twist, -r.edgeTrim * s.edge)
  if (see > .001) {
    const { target, angle } = facing(s.rigid, s.normal, unit(plane(s.vel, s.normal)))
    const axis = add(add(cross(s.rigid.r, target.r), cross(s.rigid.u, target.u)), cross(s.rigid.f, target.f))
    const limit = Math.min(a.spotAngle * DEG, angle)
    correction = blend(correction, mul(unit(axis, UP), limit), see)
  }
  // This is relative motion of the legs under the torso. The untrimmed rigid
  // frame is integrated separately, including while the feet are spotting.
  s.trim = blend(s.trim, mul(correction, air), decay(DT, r.trimLag))
  const rad = length(s.trim)
  s.frame = rad > 1e-8 ? turn(s.rigid, mul(s.trim, 1 / rad), rad) : s.rigid
}
export function land(s: State, c: Settings, hit: Ground) {
  const a = c.flight, b = c.body, mat = c[hit.kind], impact = c.impact
  const course = unit(plane(s.vel, hit.n), s.course)
  const raw = facing(s.rigid, hit.n, course)
  const feet = facing(s.frame, hit.n, course)
  s.rawError = raw.angle; s.error = feet.angle
  s.efh = s.normalSpeed ** 2 / (2 * b.gravity)
  s.thump = Math.sqrt(s.efh)
  s.impactTick = s.tick
  s.lastAir = s.air
  s.air = 0
  const timing = clamp(impact.timingBase + impact.timingFlex * s.flex + impact.timingRate * s.flexRate)
  const limit = mat.cushion * (a.crashHeight + impact.timingBonus * timing + impact.reflexBonus * (b.reflex - .86))
  const alignment = a.landingAngle * DEG * (impact.rawTolerance + impact.assistedTolerance * b.reflex)
  const fail = s.efh > limit || feet.angle > alignment || raw.angle > Math.PI * impact.maxMismatch
  s.landing = fail ? 'crash' : s.efh > a.cleanHeight * mat.cushion ? 'heavy' : 'clean'
  s.course = course
  s.set = v(); s.lipRate = 0; s.butter = 0
  s.grabL = s.grabR = 0
  if (fail) {
    s.mode = 'crash'; s.crash = 0; s.falls++
    s.tumble = mad(s.omega, feet.target.r, impact.tumbleRate + Math.min(impact.tumbleLimit, s.speed * impact.tumbleGain))
    const friction = a.tumbleFriction * Math.abs(s.normalSpeed) * impact.slideLoss
    const tangent = plane(s.vel, hit.n)
    s.vel = mad(mul(tangent, 1 - clamp(friction / Math.max(.1, length(tangent)))), hit.n, s.normalSpeed * impact.rebound)
    return
  }
  s.mode = 'snow'
  s.switch = feet.backwards
  s.attack = Math.atan2(dot(s.frame.f, feet.target.r), dot(s.frame.f, feet.target.f))
  s.frame = s.contact = basis(hit.n, s.frame.f)
  s.momentum = s.omega = s.trim = v()
  // Snow crush dissipates part of the normal speed. The remaining velocity
  // compresses the driven leg spring over the following integration steps.
  const cushion = clamp((mat.cushion - 1) * impact.softLoss, 0, impact.crushLimit)
  s.vel = mad(s.vel, hit.n, -s.normalSpeed * cushion)
  s.soak = Math.min(impact.flexLimit, impact.impactFlex * s.thump)
}

export function collapse(s: State, c: Settings) {
  if (s.mode !== 'crash') return 0
  return smooth(0, c.impact.collapseTime, s.crash) * (1 - smooth(c.flight.recovery - c.impact.riseTime - .02, c.flight.recovery, s.crash))
}
export function freeBoot(s: State, c: Settings, side: number, stance: number, fold: number, grab: number) {
  return along(s.p, s.frame, side * stance * (.47 - .17 * fold), -c.body.height + .52 * fold + .084 * grab, .26 * fold)
}
function scatter(s: State, c: Settings, world: Terrain) {
  if (!s.loose.length) {
    const stance = c.ski.stance * (1 + .17 * Math.abs(s.lean))
    const fold = Math.max(.72, s.flex)
    s.loose = [-1, 1].map(side => ({
      p: freeBoot(s, c, side, stance, fold, 0), vel: add(s.vel, local(s.frame, side * 2, 2.2, side * 1.9)),
      frame: turn(s.frame, s.frame.r, .19 * fold), spin: side * 4.5,
    }))
  }
  s.loose = s.loose.map(item => {
    const p = mad(item.p, item.vel, DT), hit = sample(world, p.x, p.z)
    let vel = v(item.vel.x, item.vel.y - c.body.gravity * DT, item.vel.z)
    let frame = turn(item.frame, UP, item.spin * DT), spin = item.spin
    if (p.y < hit.h + .022) {
      p.y = hit.h + .022
      vel = mul(plane(vel, hit.n), 1 - .58 * DT)
      frame = basis(hit.n, frame.f); spin *= 1 - DT * 1.8
    }
    return { p, vel, frame, spin }
  })
}
export function tumble(s: State, c: Settings, world: Terrain) {
  const a = c.flight, b = c.body
  s.crash += DT
  const rise = smooth(a.recovery - c.impact.riseTime, a.recovery, s.crash)
  const floor = .305 + (b.height - .305) * rise
  const height = s.height
  let vel = v(s.vel.x, s.vel.y - b.gravity * DT, s.vel.z)
  if (height <= floor + .12) {
    // A tumbling body ploughs a much larger snow cross-section than two skis.
    // Integrate quadratic drag implicitly: no sign change even at high speed.
    const plough = a.snowDrag * (1 + c.impact.powderDrag * c[s.snow].sink)
    vel = mul(vel, 1 / (1 + plough * length(vel) * DT))
  }
  if (height <= floor + .03 && dot(vel, s.normal) < 0) {
    const speed = -dot(vel, s.normal)
    const tangent = plane(vel, s.normal)
    vel = mad(mul(tangent, Math.max(0, 1 - a.tumbleFriction * speed / Math.max(.1, length(tangent)))), s.normal, speed * (1 - a.reboundLoss))
    s.thump = Math.max(s.thump, .065 * speed)
    s.tumble = mul(s.tumble, c.impact.rollDamping)
  }
  s.vel = vel
  s.p = mad(s.p, vel, DT)
  const bed = support(world, s.p.x, s.p.z, s.p.y - .38, s.platform).h - s.sink
  s.p.y = Math.max(s.p.y, bed + floor)
  s.course = unit(plane(s.vel, s.normal), s.course)
  s.load = s.leftLoad = s.rightLoad = s.pressure = 0
  if (s.crash > c.impact.releaseDelay && rise < .94) scatter(s, c, world)
  const amount = length(s.tumble)
  const rigid = turn(s.frame, unit(s.tumble), amount * DT)
  const straight = basis(s.normal, s.course)
  s.frame = basis(unit(blend(rigid.u, straight.u, rise)), unit(blend(rigid.f, straight.f, rise)))
  if (s.crash >= a.recovery && s.p.y - bed < b.height + b.extension) {
    s.mode = 'snow'; s.switch = false; s.attack = s.crash = s.butter = s.soak = 0
    s.frame = s.contact = s.rigid = straight
    s.momentum = s.tumble = s.omega = s.trim = v(); s.loose = []
    s.vel = plane(s.vel, s.normal)
  }
}
