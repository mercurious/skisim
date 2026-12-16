import { DT, defaults, type Settings, type Surface } from './config.ts'
import type { Intent } from './control.ts'
import { DEG, PI, TAU, add, approach, basis, clamp, cross, decay, direction, dot, length, mad, mix, mul, plane, rotate, smooth, trackFrame, unit, v, wrap, type Basis, type Vec } from './math.ts'
import { sample, support, type Terrain } from './terrain.ts'
import { trunk } from './props.ts'
import { Snowfield } from './snow.ts'
import { atRest, freeFall, land, lift, spot, torque, tumble, type Flight } from './flight.ts'

export type Drop = { x: number, z: number, speed?: number, yaw?: number, switch?: boolean, above?: number, velocity?: Vec }
export type Mode = 'snow' | 'air' | 'crash'
export interface State extends Flight {
  tick: number, mode: Mode, p: Vec, vel: Vec, normal: Vec, ground: number, platform: number, frame: Basis, course: Vec, switch: boolean
  snow: Surface, sink: number, speed: number, edge: number, fore: number, twist: number, pitch: number, flex: number, flexRate: number
  attack: number, slip: number, yield: number, chatter: number, lean: number, crossover: number, pressure: number
  load: number, leftLoad: number, rightLoad: number, leftEdge: number, rightEdge: number
  bend: number, elastic: number, normalSpeed: number, height: number, lateral: number
  butter: number, wheelie: number, plant: number, stroke: number
  spine: Basis, bodyLoad: number, glance: number
  air: number, lastAir: number, thump: number, efh: number, impactTick: number, falls: number, crash: number
}
function initial(world: Terrain, c: Settings, drop: Drop): State {
  const { x, z, speed = 0, yaw = 0, above = 0 } = drop
  const { n, h, kind, platform } = support(world, x, z, Infinity)
  const travel = basis(n, direction(yaw))
  const frame = basis(n, mul(travel.f, drop.switch ? -1 : 1))
  const vel = drop.velocity ?? mul(travel.f, speed)
  const pressure = above ? 0 : n.y
  return {
    ...atRest(frame, c),
    tick: 0, mode: above > 0 ? 'air' : 'snow',
    p: v(x, h + c.body.height + above, z), vel, normal: n, ground: h, platform,
    frame, course: travel.f, switch: !!drop.switch,
    snow: kind, sink: 0, speed: length(vel), edge: 0, fore: 0, twist: 0, pitch: 0, flex: 0, flexRate: 0,
    attack: 0, slip: 0, yield: 0, chatter: 0, lean: 0, crossover: 0, pressure,
    load: pressure, leftLoad: .5 * pressure, rightLoad: .5 * pressure, leftEdge: 0, rightEdge: 0,
    bend: 0, elastic: 0, normalSpeed: dot(vel, n), height: c.body.height + above, lateral: 0,
    butter: 0, wheelie: 0, plant: 0, stroke: 0,
    spine: frame, bodyLoad: pressure, glance: drop.switch ? 1 : 0,
    air: 0, lastAir: 0, thump: 0, efh: 0, impactTick: -1, falls: 0, crash: 0,
  }
}

export class Simulation {
  world: Terrain
  config: Settings
  snow = new Snowfield()
  s: State
  constructor(world: Terrain, drop: Drop, config = defaults()) {
    this.world = world
    this.config = config
    this.s = initial(world, config, drop)
  }

  step(input: Intent) {
    const { s, config: c } = this
    const { body: b, ski: k, transfer, impact } = c
    const snow = c[s.snow]
    s.tick++
    const prevEdge = s.edge
    s.edge = approach(s.edge, input.edge * DEG * k.maxEdge, DT, snow.response)
    s.fore = approach(s.fore, input.fore, DT, c.response.hips)
    const twist = s.twist, pitch = s.pitch
    s.twist = approach(twist, input.twist, DT, c.response.shoulders)
    s.pitch = approach(pitch, input.pitch, DT, c.response.pitch)
    s.twistRate = (s.twist - twist) / DT
    s.pitchRate = (s.pitch - pitch) / DT
    const old = s.flex
    s.flex = approach(old, input.flex, DT, c.response.legs)
    s.flexRate = approach(s.flexRate, (s.flex - old) / DT, DT, c.response.pushRate)
    const releasing = Math.max(0, -s.flexRate)
    s.stroke = approach(s.stroke, releasing, DT, releasing > s.stroke ? transfer.strokeAttack : transfer.strokeRelease)
    const rolling = (Math.abs(prevEdge) - Math.abs(s.edge)) / DT
    const change = smooth(transfer.rollStart, transfer.rollFull, rolling) * smooth(transfer.releaseEdge, transfer.floatEdge, Math.abs(prevEdge))
    s.crossover = approach(s.crossover, change, DT, change > s.crossover ? transfer.unloadTime : transfer.reloadTime)
    if (s.edge * prevEdge <= 0 && s.edge !== prevEdge) s.plant = Math.sign(s.edge)
    s.plant = approach(s.plant, 0, DT, transfer.poleTime)
    s.thump = approach(s.thump, 0, DT, impact.thumpTime)

    if (s.mode === 'air') freeFall(s, c, input)
    else if (s.mode === 'crash') tumble(s, c, this.world)
    else this.ride()

    const before = s.platform
    const footY = s.p.y - (s.mode === 'air' ? b.height - impact.landingReach * s.flex : Math.min(.83, s.height))
    const hit = support(this.world, s.p.x, s.p.z, footY, before)
    s.platform = hit.platform
    s.speed = length(s.vel)
    s.normal = hit.n
    s.ground = hit.h
    s.snow = hit.kind
    const layer = c[hit.kind].sink
    if (hit.platform >= 0 || !layer) s.sink = 0
    else {
      const depth = layer / (1 + (s.speed / k.planeSpeed) ** 2)
      // Read old grooves ahead of the brush, never recursively cut deeper.
      const prior = this.snow.depth(s.p.x + s.course.x, s.p.z + s.course.z)
      const crater = clamp(s.thump, 0, 2) * Math.min(transfer.craterLimit, layer * transfer.crushFraction)
      const target = Math.max(depth + crater, prior)
      let sink = approach(s.sink, target, DT, crater > .001 ? transfer.cushionTime : c.response.sinkTime)
      // The running end meets a hard patch first. Climb out of the softer
      // layer over the time it takes the binding to reach that boundary.
      // A lip with empty space underneath is not a hard patch.
      if (s.mode === 'snow' && layer > .015) {
        const reach = transfer.probeLength * k.length
        const tip = sample(this.world, s.p.x + reach * s.course.x, s.p.z + reach * s.course.z)
        const capacity = c[tip.kind].sink
        if (capacity < sink && tip.h >= hit.h + reach * s.course.y - .06) {
          // Limit rise by distance, not a time filter: otherwise the ski
          // can spring clear of its own freshly compacted trench in one tick.
          const rise = Math.max(target, s.sink) * s.speed * DT / reach
          sink = Math.max(capacity, Math.min(sink, s.sink - rise))
        }
      }
      s.sink = Math.min(layer + crater, sink)
    }
    s.height = s.p.y - hit.h + s.sink
    s.normalSpeed = dot(s.vel, hit.n)
    if (s.mode === 'snow') {
      const f = unit(plane(s.vel, hit.n), s.course)
      s.course = f
      const angle = s.attack + s.butter + (s.switch ? PI : 0)
      s.frame = s.pressure < .025 && s.normalSpeed > .1 ? s.contact : basis(hit.n, rotate(f, hit.n, angle))
      if (s.height > b.height + b.extension && (s.normalSpeed > 0 || before !== s.platform)) lift(s)
    } else if (s.mode === 'air') {
      spot(s, c)
      if (s.height <= b.height - impact.landingReach * s.flex && s.normalSpeed < 0) land(s, c, hit)
    }
    const wall = this.world.works?.wall(s.p, s.platform)
    if (wall) s.p = mad(s.p, wall.n, wall.depth + .003)
    const collision = wall ? { n: wall.n, closing: Math.max(0, -dot(wall.n, s.vel)) } : trunk(this.world, s)
    if (collision) {
      const { n, closing } = collision
      s.vel = mad(s.vel, n, closing * impact.wallResponse)
      s.speed = length(s.vel)
      if (closing > c.flight.collisionSpeed && s.mode !== 'crash') {
        s.thump = closing * .18
        s.impactTick = s.tick
        s.efh = closing * closing / (2 * b.gravity)
        s.landing = s.mode = 'crash'
        s.tumble = mad(s.omega, cross(n, s.normal), .43 * closing)
        s.falls++; s.crash = 0
      }
    }
    // The feet align at contact, but the torso has inertia. Keep its response
    // on the physics clock so both lenses, including rewind, see the same body.
    const lag = c.response.torso * (s.mode === 'air' ? .27 : 1)
    s.spine = trackFrame(s.spine, s.frame, decay(DT, lag))
    s.bodyLoad = approach(s.bodyLoad, s.load, DT, c.response.loadLag)
    s.glance = approach(s.glance, s.switch && s.mode === 'snow' ? 1 : 0, DT, c.response.shoulders * 1.55)
    this.snow.step(s, c)
    return s
  }

  private ride() {
    const { s, config: c } = this
    const { body: b, ski: k, transfer, shear: grip, butter, impact } = c
    const snow = c[s.snow]
    const n = s.normal, g = b.gravity, gN = g * n.y
    const vn = dot(s.vel, n)
    const vt = mad(s.vel, n, -vn)
    const speed = length(vt)
    let f = speed > .08 ? mul(vt, 1 / speed) : unit(plane(s.course, n))
    // At the top of a traverse gravity may reverse travel. The tips must stay
    // where they were: reverse the running basis, not the physical skis.
    if (speed < .034 && g * f.y > gN * snow.glide && Math.abs(s.twist) < .2) {
      f = mul(f, -1); s.switch = !s.switch
    }
    const r = cross(n, f)
    const flex = clamp(s.flex)
    const rough = snow.rough * (.58 * Math.sin(7 * s.p.z + 3 * s.p.x) + .42 * Math.sin(12.7 * s.p.x - 3.3 * s.p.z))

    // A unilateral, driven leg spring. Its work on the COM is N times normal velocity;
    // no adjustment to forward speed is needed to pump a transition.
    const impactWindow = s.impactTick >= 0 && (s.tick - s.impactTick) * DT < impact.impactWindow
    const compression = clamp(b.height - s.height, 0, impact.maxCompression)
    s.soak = Math.max(approach(s.soak, 0, DT, c.flight.soakTime), impactWindow ? compression * c.flight.reboundLoss : 0)
    const rest = b.height - Math.max(b.compression * flex, s.soak) - k.crossover * b.reflex * s.crossover
    const compliance = (1 - flex * b.absorption) / Math.sqrt(snow.cushion)
    const spring = (rest - s.height) * n.y * b.stiffness * compliance
    const damping = -vn * b.damping * Math.sqrt(compliance)
    const drive = b.push * Math.max(0, Math.min(transfer.driveLimit, -s.flexRate - b.pumpRate))
    // A flexed skier has spare extension. Follow the receding snow with
    // light foot pressure, fading out at the reach or extension-rate limit.
    // This reaction acts on the COM too; it is not a visual contact lock.
    const follow = b.reflex * b.footPressure * gN * flex * smooth(b.height + b.extension, b.height, s.height)
      * smooth(b.reachSpeed, .5 * b.reachSpeed, vn)
    const N = clamp(gN * (1 + grip.roughLoad * rough) + spring + damping + drive, follow, g * c.response.maxLegForce)
    const support = N / g
    const edge = Math.abs(s.edge), sign = Math.sign(s.edge)
    const engaged = smooth(grip.edgeStart, c.response.edgeBite, edge)
    const pressure = smooth(grip.loadStart, grip.loadFull, support)
    const tip = s.fore * (s.switch ? -1 : 1)
    const nose = smooth(butter.pressureStart, butter.pressureFull, Math.abs(tip)) * (1 - smooth(butter.flatEdge, butter.edgeCutoff, edge))
    s.wheelie = approach(s.wheelie, nose * Math.sign(s.fore), DT, k.pressTime)
    const buttering = nose * smooth(butter.windStart, butter.windFull, Math.abs(s.twist))
    if (buttering > .01) s.butter = wrap(s.butter + s.twist * buttering * DT * (c.response.spinPivot + speed * butter.spinPerSpeed))
    else {
      if (Math.abs(s.butter) > PI / 2) { s.butter = wrap(s.butter + PI); s.switch = !s.switch }
      s.butter = approach(s.butter, 0, DT, butter.settleTime)
    }

    // Geometric cut and finite shear cone are different constraints. At speed the
    // ski cannot hold the ideal arc and its angle of attack builds progressively.
    const curvature = sign * engaged * snow.cut * pressure * (1 + k.tipBite * tip) / (k.sidecut * Math.cos(edge))
    const gSide = -g * r.y
    const edgeLock = mix(c.response.floatGrip, 1, engaged) * pressure * snow.cut
    const target = speed * speed * curvature - gSide * edgeLock
    const balance = Math.tan(edge) + k.angulation + grip.flatBalance * (1 - engaged)
    const yieldLimit = snow.grip * mix(grip.flatStrength, 1, Math.sin(edge)) * (1 + grip.roughGrip * rough)
    const capacity = Math.min(balance, yieldLimit) * N * (1 - grip.aftPenalty * Math.max(0, -tip) ** 2)
    const ratio = Math.abs(target) / Math.max(.1, capacity)
    const shear = smooth(grip.onset, c.response.fullSkid, ratio) * pressure
    const scrape = smooth(c.response.gripWarning, grip.chatterFull, ratio) * pressure
    s.yield = approach(s.yield, shear, DT, grip.onsetTime)
    s.chatter = approach(s.chatter, scrape * (1 - grip.chatterLoss * shear) + .17 * Math.abs(rough), DT, grip.chatterTime)
    const chatter = Math.sin(s.tick * DT * TAU * k.chatter) * s.chatter * (grip.chatterLevel + snow.rough * grip.roughChatter)
    const rail = capacity < .01 ? 0 : target / Math.pow(1 + Math.pow(ratio, k.gripKnee), 1 / k.gripKnee)
    const drift = Math.sign(target) * k.driftAngle * DEG * (s.yield * (1 + grip.skidSpread * Math.max(0, ratio - 1) / Math.max(1, ratio)) + grip.initialDrift * scrape)
    const washed = sign * c.response.tailWash * Math.max(0, -tip) ** 3 * engaged
    const steer = s.twist * Math.abs(s.twist) * (1 - nose)
    const pivot = steer * k.pivot * DEG
    s.attack = approach(s.attack, clamp(pivot + drift + washed, -1.55, 1.55), DT, k.pivotTime * (.75 + snow.response * 3))
    const alpha = s.attack + s.butter
    const sinA = Math.sin(alpha), cosA = Math.cos(alpha)
    s.slip = -sinA * speed
    const skid = smooth(grip.pivotStart, grip.pivotFull, Math.abs(steer) + Math.abs(Math.sin(s.butter)))
    const cutForce = mix(rail * (1 + chatter), Math.sign(sinA) * N * Math.min(snow.grip, k.steer), skid)
    const lateral = cutForce * cosA * smooth(.18, 2, speed)
    const load = Math.hypot(N, lateral) / g
    s.load = load
    s.pressure = support
    s.lateral = lateral
    torque(s, c, f)
    const stance = s.switch ? -1 : 1
    const bias = c.response.loadSplit * Math.tanh(lateral / (grip.splitForce * g)) * stance
    s.leftLoad = load * (.5 + bias)
    s.rightLoad = load - s.leftLoad
    s.leftEdge = s.edge * (.942 + .058 * sign * stance)
    s.rightEdge = s.edge * (.942 - .058 * sign * stance)
    const inclination = Math.atan2(lateral, Math.max(.46 * g, N))
    s.lean = approach(s.lean, clamp(inclination, -1.09, 1.09), DT, c.response.lean)

    // Bend stores joules paid for by forward work. Only the recoverable fraction
    // returns on release; the rest stays in the snow.
    const flexForce = b.mass * load * g * (.5 + .5 * engaged)
    const bend = approach(s.bend, flexForce / k.flexStiffness, DT, c.response.springTime)
    const elastic = .5 * k.flexStiffness * bend * bend
    const cost = (elastic - s.elastic) / (b.mass * DT)
    s.bend = bend
    s.elastic = elastic
    const cda = mix(b.standingCdA, b.tuckCdA, flex)
    const drag = .5 * b.airDensity * cda * speed * speed / b.mass
    const plough = Math.abs(sinA * cutForce) + snow.sink * N * grip.plough / (1 + (speed / k.planeSpeed) ** 2)
    const brake = load * g * snow.glide * (1 + grip.roughDrag * rough) + plough + drag
    const stroke = smooth(transfer.poleCutoff, transfer.poleFull, speed) * Math.max(0, s.fore) * pressure
    if (stroke > .1) s.plant = stroke * Math.sin(s.tick * DT * TAU * transfer.poleCadence)
    const along = -g * f.y - brake + stroke * b.poleDrive
    const next = Math.max(0, speed + along * DT)
    const paid = cost > 0 ? Math.min(cost, next * next / (2 * DT)) : cost * k.rebound
    const energySpeed = Math.sqrt(Math.max(0, next * next - 2 * DT * paid))
    const turn = clamp((gSide + lateral) * DT / Math.max(.3, speed), -.12, .12)
    const tangent = mad(mul(f, Math.cos(turn)), r, Math.sin(turn))
    const normal = vn + (N - gN) * DT
    const newV = mad(mul(tangent, energySpeed), n, normal)
    s.p = mad(s.p, add(s.vel, newV), DT * .5)
    s.vel = newV
    // Hard anatomical bottom-out. An impact must dissipate, never reflect.
    if (normal < 0 && s.height < c.response.bottomOut) {
      s.vel = plane(newV, n)
      s.p.y += c.response.bottomOut - s.height
    }
  }

}

export function skiFrame(frame: Basis, edge: number) { return { ...frame, u: rotate(frame.u, frame.f, -edge), r: rotate(frame.r, frame.f, -edge) } }
export function energy(s: State, config: Settings) {
  return config.body.mass * (s.p.y * config.body.gravity + dot(s.vel, s.vel) / 2) + s.elastic
}
export function base(s: State): Vec { return v(s.p.x, s.ground - s.sink, s.p.z) }
