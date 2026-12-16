import test from 'node:test'
import assert from 'node:assert/strict'
import { neutral } from '../src/control.ts'
import { line } from '../src/lines.ts'
import { pose, skiPoint } from '../src/pose.ts'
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

test('turns and air keep the rider framed and the two lenses above the surface', () => {
  for (const id of ['linked', 'backflip', 'spin', 'offaxis', 'switch', 'rollers']) {
    const { peak } = motion(id, 5)
    assert.ok(peak.cameraClearance >= .2 && peak.framing < .95, id)
    assert.ok(peak.followDegreesPerFrame < 2 && peak.povDegreesPerFrame < 10, id)
    assert.ok(peak.armSpan <= .7 && peak.kneeDistance > .24 && peak.headStep < .51, id)
    if (id === 'linked') assert.ok(peak.outsideAdvantage > .06)
    if (id === 'switch') assert.ok(peak.tipFraming < 1, 'spot the downhill ski length before touchdown')
  }
})
