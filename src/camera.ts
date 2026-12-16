import { DT, type Settings } from './config.ts';
import { DEG, UP, add, approach, basis, blend, clamp, cross, decay, direction, heading, mad, mix, mul, rotate, smooth, sub, trackFrame, unit, v, wrap, type Basis, type Vec } from './math.ts';
import type { State } from './sim.ts';
import type { Terrain } from './terrain.ts';

export type Lens = 'follow' | 'pov' | 'overhead' | 'cinema'
export interface View extends Basis { eye: Vec, fov: number, blur: number }

// Spot a change of stance with the eyes *before* touchdown. Looking along the
// original end of the skis until contact would demand a sudden 180° head turn.
function pickup(s: State, c: Settings, t: Terrain, path: Vec) {
  if (s.air < .13 || s.vel.y > 0 || !c.body.reflex) return 0
  const clearance = (dt: number) => s.p.y - c.body.height + dt * (s.vel.y - .5 * c.body.gravity * dt)
    - t.height(s.p.x + dt * s.vel.x, s.p.z + dt * s.vel.z)
  let lo = 0, hi = .7
  if (clearance(hi) > 0) return 0
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2
    if (clearance(mid) > 0) lo = mid
    else hi = mid
  }
  const omega = Math.hypot(s.omega.x, s.omega.y, s.omega.z)
  const predicted = rotate(s.rigid.f, unit(s.omega, UP), hi * omega)
  const reversing = (predicted.x * path.x + predicted.z * path.z < 0) !== s.switch
  const look = reversing ? smooth(.68, .51, hi) : smooth(.22, .045, hi)
  return look * smooth(.07, .55, s.rigid.u.y) * c.body.reflex
}

function clearSight(t: Terrain, from: Vec, to: Vec) {
  // Lift only the boom endpoint. Check the entire segment, not just the lens.
  let extra = 0
  for (let i = 1; i <= 16; i++) {
    const q = i / 16
    const x = mix(from.x, to.x, q), z = mix(from.z, to.z, q)
    extra = Math.max(extra, (t.height(x, z) + .24 - mix(from.y, to.y, q)) / q)
  }
  to.y += extra
  return extra
}

export class Camera {
  lens: Lens = 'follow'
  private yaw = 0
  private slope = 0
  private bank = 0
  private load = 0
  private lift = 0
  private fov = 0
  private elevation = 0
  private active = false
  private eyeY = 0
  private headFrame = basis(UP, direction(0))
  reset() { this.active = false }
  snapshot() {
    const { yaw, slope, bank, load, lift, fov, elevation, active, eyeY, headFrame } = this
    return { yaw, slope, bank, load, lift, fov, elevation, active, eyeY, headFrame }
  }
  step(s: State, c: Settings, world: Terrain) {
    const p = c.camera, m = c.cameraMotion
    const dt = this.active ? DT : 100
    const air = s.mode === 'air'
    const angle = heading(s.speed > 1 ? s.vel : s.course)
    const turnLag = p.turnLag * (air ? m.flightTurnLag : 1)
    const maxTurn = p.chaseSpeed * DEG * dt
    this.yaw += clamp(wrap(angle - this.yaw) * decay(dt, turnLag), -maxTurn, maxTurn)
    const f = direction(this.yaw)
    const ahead = m.preview + s.speed * m.previewTime
    const drop = world.height(s.p.x + f.x * ahead, s.p.z + f.z * ahead) - s.ground
    const grade = Math.atan2(drop, ahead)
    const slope = clamp(air ? mix(grade, Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z)), m.flightPitch) : grade, -1, .42)
    this.slope = approach(this.slope, slope, dt, air ? m.flightGradeLag : m.gradeLag)
    this.bank = approach(this.bank, air ? 0 : -s.lean * p.bank, dt, air ? m.bankRelease : m.bankLag)
    this.load = approach(this.load, clamp(s.load - 1, 0, m.peakLoad), dt, s.load > 1.1 ? m.sinkLag : m.reboundLag)
    this.lift = approach(this.lift, clamp(1 - s.load), dt, air ? m.airFloatLag : m.floatLag)
    this.elevation = approach(this.elevation, -p.sink * this.load + p.float * this.lift, dt, m.heightLag)
    this.fov = approach(this.fov, p.speedFov * smooth(m.fieldStart, m.fieldFull, s.speed), dt, m.fieldLag)
    const predicted = this.eyeY + s.vel.y * DT
    this.eyeY = approach(predicted, s.p.y, dt, .094 - .045 * Math.min(1, this.load))
    const slopeF = rotate(f, direction(this.yaw + Math.PI / 2), -this.slope)
    const slopeUp = cross(slopeF, direction(this.yaw + Math.PI / 2))
    const facing = s.switch ? mul(s.frame.f, -1) : s.frame.f
    const tracking = air && !p.steady
    let desired = basis(slopeUp, unit(blend(slopeF, facing, s.mode === 'snow' ? .33 : 0)))
    if (s.mode === 'snow') {
      // Look through a smear but keep the downhill edge in peripheral view.
      // In a compression the runout ahead is flatter than the ski underneath.
      const under = Math.asin(clamp(s.course.y, -1, 1))
      const dip = p.slashDip * DEG * smooth(.29, .94, Math.abs(s.attack)) + m.lookDownhill * (this.slope - under)
      if (dip) desired = basis(rotate(desired.u, desired.r, dip), rotate(desired.f, desired.r, dip))
      // In a sustained press the torso comes around with the skis. A
      // heading-only camera would look through the uphill shoulder at 180°.
      const press = smooth(.16, .81, Math.abs(s.wheelie))
      if (press) desired = trackFrame(desired, basis(s.frame.u, facing), press)
    }
    if (tracking) {
      const seek = pickup(s, c, world, f)
      const head = s.switch ? mul(s.rigid.f, -1) : s.rigid.f
      const rigid = basis(s.rigid.u, head)
      desired = seek > 0 ? trackFrame(rigid, desired, seek) : rigid
    }
    const response = decay(dt, tracking ? p.airLag : p.headLag)
    this.headFrame = trackFrame(this.headFrame, desired, response, p.headSpeed * DEG * dt)
    this.active = true
  }
  view(s: State, c: Settings, world: Terrain, head: Vec, aspect: number): View {
    const cfg = c.camera, m = c.cameraMotion
    if (!this.active) this.step(s, c, world)
    const right = direction(this.yaw + Math.PI / 2)
    const horizon = direction(this.yaw)
    const forward = rotate(horizon, right, -this.slope)
    const up = cross(forward, right)
    const extra = clamp((1.2 - aspect) * 18, 0, 16)
    let fov = cfg.fov + this.fov + extra
    const blur = cfg.blur * smooth(8, 36, s.speed) * (1 - this.lift * .86)
    if (this.lens === 'overhead') {
      const eye = add(s.p, v(0, 56, -15))
      return { eye, f: v(0, -1, 0), r: v(1), u: v(0, 0, 1), fov: 62, blur: 0 }
    }
    if (this.lens === 'cinema') {
      const phase = s.tick * DT * .41 + .07
      const angle = cfg.orbit * Math.sin(phase)
      const distance = cfg.boom + .86 * this.lift + .43 * Math.cos(phase * .51)
      const side = rotate(forward, up, angle)
      const focus = v(s.p.x, this.eyeY - .024, s.p.z)
      const eye = mad(mad(focus, side, -distance), up, 1.11 + Math.cos(phase * .81) * .65)
      clearSight(world, focus, eye)
      world.works?.lens(eye, s.p)
      const aim = unit(sub(mad(focus, forward, .73), eye))
      const r = unit(cross(UP, aim))
      const f = rotate(aim, r, -3.4 * DEG)
      return { eye, f, r, u: cross(f, r), fov: cfg.replayFov + extra, blur: blur * .43 }
    }
    if (this.lens === 'pov') {
      const body = this.headFrame
      // At a switch takeoff look out over the leading shoulder, not through it.
      const eye = mad(mad(head, body.f, .035 + .146 * s.glance), body.u, this.elevation * m.headTravel)
      eye.y = Math.max(world.height(eye.x, eye.z) + .21, eye.y)
      world.works?.lens(eye, s.p)
      const gaze = rotate(body.f, body.r, (cfg.headDip - m.airDipRelief * this.lift - this.fov * .17) * DEG)
      const r = rotate(body.r, gaze, this.bank)
      fov = cfg.povFov + this.fov + extra
      return { eye, r, f: gaze, u: cross(gaze, r), fov, blur }
    }
    const center = v(s.p.x, this.eyeY + .07, s.p.z)
    const distance = cfg.distance + m.chaseLift * this.lift - m.chaseLoad * this.load
    const eye = mad(mad(center, forward, -distance), up, cfg.height + this.elevation)
    clearSight(world, center, eye)
    world.works?.lens(eye, s.p)
    const gaze = unit(sub(center, eye))
    const wall = smooth(.45, .8, s.spine.f.y * (s.switch ? -1 : 1)) * (1 - this.lift)
    const room = m.leadAngle + this.lift * m.airborneLead - 6.4 * smooth(.11, .42, this.slope) - m.wallCorrection * wall
    const aim = rotate(gaze, right, -room * DEG)
    const r = unit(rotate(unit(cross(UP, aim)), aim, this.bank))
    return { eye, r, u: cross(aim, r), f: aim, fov, blur }
  }
}
