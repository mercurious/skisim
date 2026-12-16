import test from 'node:test'
import assert from 'node:assert/strict'
import { Camera } from '../src/camera.ts'
import { neutral } from '../src/control.ts'
import { HZ } from '../src/config.ts'
import { line } from '../src/lines.ts'
import { pose, skiPoint } from '../src/pose.ts'
import { sub, dot, length } from '../src/math.ts'
import { Simulation } from '../src/sim.ts'
import { airInput, throws } from '../src/sets.ts'
import { motion } from './motion.ts'

test('the last unsupported length of ski clears the back of the lip before the flight flag', () => {
  const route = line('park'), sim = new Simulation(route.terrain, route.drop), u = neutral()
  let free = 0, minimum = Infinity
  while (sim.s.p.z < 3738 && sim.s.tick < 1200) {
    const s = sim.step(airInput(sim.s, throws.backflip, u, 3735))
    if (s.p.z < 3734 || s.pressure > .025) continue
    if (s.mode === 'snow') free++
    const body = pose(s, sim.config, route.terrain)
    for (const leg of body.legs) for (let i = -12; i <= 12; i++) {
      const q = skiPoint(leg, s, sim.config, route.terrain, i / 12)
      minimum = Math.min(minimum, q.y - route.terrain.height(q.x, q.z))
    }
  }
  assert.ok(free > 0 && minimum > -.013, `Minimum ski height ${minimum}`)
})

test('the loaded end stays under the rider as the bindings rotate in a butter', () => {
  for (const id of ['nose', 'tail']) {
    const spec = line(id), sim = new Simulation(spec.terrain, spec.drop), u = neutral()
    const sign = id === 'nose' ? 1 : -1
    const camera = new Camera()
    camera.lens = 'pov'
    let held = 0, backward = false
    for (let i = 0; i < 3 * HZ; i++) {
      const s = sim.step(spec.steer(sim.s, sim.config, u))
      camera.step(s, sim.config, spec.terrain)
      if (s.wheelie * sign < .94) continue
      const { legs, head } = pose(s, sim.config, spec.terrain)
      const look = camera.view(s, sim.config, spec.terrain, head, 16 / 9)
      assert.ok(dot(look.f, s.spine.f) > .65, 'eyes follow the body around the press')
      for (const leg of legs) {
        const pressed = skiPoint(leg, s, sim.config, spec.terrain, .75 * sign)
        const high = skiPoint(leg, s, sim.config, spec.terrain, -.75 * sign)
        const gap = pressed.y - spec.terrain.height(pressed.x, pressed.z) + s.sink
        assert.ok(Math.abs(gap) < .03 && high.y - spec.terrain.height(high.x, high.z) > .3)
        assert.ok(Math.hypot(pressed.x - s.p.x, pressed.z - s.p.z) < .32)
        assert.ok(length(sub(leg.hip, leg.ankle)) < .91)
      }
      if (dot(s.frame.f, s.course) < -.95) backward = true
      held++
    }
    assert.ok(held > 150 && backward && !sim.s.switch && sim.s.falls === 0)
  }
})

test('turns and air keep the rider framed and the two lenses above the surface', () => {
  for (const id of ['linked', 'backflip', 'frontflip', 'spin', 'offaxis', 'switch', 'rollers']) {
    const { peak } = motion(id, 5)
    assert.ok(peak.cameraClearance >= .2 && peak.framing < .95, id)
    assert.ok(peak.followDegreesPerFrame < 2 && peak.povDegreesPerFrame < 10 && peak.povRollStep < 8, id)
    assert.ok(peak.relativeHeadStep < .15, id)
    assert.ok(peak.armSpan <= .7 && peak.kneeDistance > .24 && peak.headStep < .51, id)
    if (id === 'linked') assert.ok(peak.outsideAdvantage > .06)
    if (id === 'switch') assert.ok(peak.tipFraming < 1, 'spot the downhill ski length before touchdown')
  }
})
