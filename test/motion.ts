import { Camera } from '../src/camera.ts'
import { DT } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { line } from '../src/lines.ts'
import { DEG, clamp, dot, length, sub, type Vec } from '../src/math.ts'
import { pose, skiPoint } from '../src/pose.ts'
import { Simulation } from '../src/sim.ts'

export function motion(name: string, seconds: number) {
  const route = line(name), world = route.terrain
  const sim = new Simulation(world, route.drop), u = neutral(), camera = new Camera()
  const c = sim.config
  const peak: Record<string, number> = {}, when: Record<string, number> = {}
  function record(label: string, value: number, min = false) {
    if (!(label in peak) || (min ? value < peak[label] : value > peak[label])) {
      peak[label] = value; when[label] = sim.s.tick * DT
    }
  }
  let head: Vec | undefined, gaze: Vec | undefined, fall: Vec | undefined, up: Vec | undefined, left: Vec | undefined, right: Vec | undefined
  let center: Vec | undefined, povRight: Vec | undefined, helmet: Vec | undefined
  let supported = 0, bothVisible = 0, eitherVisible = 0
  while (sim.s.tick * DT < seconds) {
    const s = sim.step(route.steer(sim.s, c, u))
    camera.step(s, c, world)
    if (s.tick % 4) continue
    const body = pose(s, c, world)
    camera.lens = 'follow'
    const follow = camera.view(s, c, world, body.head, 16 / 9)
    camera.lens = 'pov'
    const pov = camera.view(s, c, world, body.head, 16 / 9)
    const angle = (a: Vec, b: Vec) => Math.acos(clamp(dot(a, b), -1, 1)) / DEG
    if (gaze) record('povDegreesPerFrame', angle(gaze, pov.f))
    if (fall) record('followDegreesPerFrame', angle(fall, follow.f))
    if (up) record('followRollStep', angle(up, follow.u))
    if (povRight) record('povRollStep', angle(povRight, pov.r))
    if (helmet) record('helmetStep', angle(helmet, body.helmet.f))
    if (head && center) {
      record('headStep', length(sub(body.head, head)))
      record('relativeHeadStep', length(sub(sub(body.head, head), sub(s.p, center))))
    }
    center = s.p; povRight = pov.r; helmet = body.helmet.f
    head = body.head; gaze = pov.f; fall = follow.f; up = follow.u
    for (const view of [follow, pov]) record('cameraClearance', view.eye.y - world.height(view.eye.x, view.eye.z), true)
    function frame(point: Vec) {
      const q = sub(point, follow.eye), scale = dot(q, follow.f) * Math.tan(DEG * follow.fov * .5)
      record('framing', Math.max(Math.abs(dot(q, follow.u)), Math.abs(dot(q, follow.r)) / (16 / 9)) / scale)
    }
    frame(body.head)
    const [l, r] = body.legs
    let visible = 0
    for (const leg of body.legs) {
      const tip = skiPoint(leg, s, c, world, 1), tail = skiPoint(leg, s, c, world, -1)
      frame(tip); frame(tail); frame(leg.hand)
      record('armSpan', length(sub(leg.shoulder, leg.hand)))
      record('legSpan', length(sub(leg.hip, leg.ankle)))
      if (s.mode === 'snow') {
        const dp = sub(s.switch ? tail : tip, pov.eye)
        const scale = Math.tan(DEG * pov.fov * .5) * dot(dp, pov.f)
        if (scale <= 0) continue
        const extent = Math.max(Math.abs(dot(dp, pov.u)), Math.abs(dot(dp, pov.r)) / (16 / 9)) / scale
        record('tipFraming', extent)
        if (extent <= 1) visible++
      }
    }
    if (s.mode === 'snow') {
      supported++
      if (visible === 2) bothVisible++
      if (visible) eitherVisible++
    }
    if (left && right && s.mode === 'snow') {
      record('leftFootStep', length(sub(l.foot, left)))
      record('rightFootStep', length(sub(r.foot, right)))
    }
    left = l.foot; right = r.foot
    record('kneeDistance', length(sub(l.knee, r.knee)), true)
    if (Math.abs(s.lean) > .6 && s.mode === 'snow') {
      const outside = s.lean > 0 !== s.switch ? l : r, inside = outside === l ? r : l
      record('outsideAdvantage', length(sub(outside.hip, outside.ankle)) - length(sub(inside.hip, inside.ankle)), true)
    }
  }
  return { name, seconds, peak, when, povTips: { supported, bothVisible, eitherVisible } }
}
