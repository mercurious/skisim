import { test } from 'node:test'
import assert from 'node:assert/strict'
import { audit } from '../src/audit.ts'
import { neutral } from '../src/control.ts'
import { parkLine } from '../src/descent.ts'
import { line } from '../src/lines.ts'
import { Mountain, bottom, vertical } from '../src/mountain.ts'
import { DEG } from '../src/math.ts'
import { sample } from '../src/terrain.ts'
import { Simulation } from '../src/sim.ts'
import { HZ } from '../src/config.ts'
import { soak } from './soak.ts'

test('changing the seed reshapes the face but preserves the vertical and rideable landings', t => {
  const reference = new Mountain(1949)
  let jumps = 0, maximum = 0
  for (const seed of [1949, 1, 2, 44, 89, 342, 7548, 810021, 402177]) {
    const world = new Mountain(seed)
    const difference = world.height(-112, 392) - reference.height(-112, 392)
    if (seed === 1949) assert.equal(difference, 0)
    else assert.ok(Math.abs(difference) > .01)
    assert.ok(Math.abs(world.height(0, 0) - world.height(0, bottom) - vertical) < 3)
    const site = sample(world, world.center(440), 440)
    assert.ok(Math.acos(site.n.y) / DEG > 37)
    for (const takeoff of world.takeoffs) {
      const hit = audit(world, takeoff)
      assert.ok(hit.efh > 0 && hit.efh < 1.5 && hit.seconds > .25 && hit.normal > 0, JSON.stringify(hit))
      assert.ok(Math.abs(hit.angle - hit.pitch) < 1)
      maximum = Math.max(maximum, hit.efh); jumps++
    }
  }
  t.diagnostic(JSON.stringify({ jumps, maximum }))
})

test('short and long entries reach the sloping aprons at cliffs and park jumps', t => {
  let worst = 0
  for (const seed of [1949, 342, 810021]) {
    const world = new Mountain(seed)
    for (const site of world.takeoffs) {
      if (!['cliff', 'cornice', 'table', 'quarter'].includes(site.type)) continue
      for (const fraction of [.9, .95, 1.05, 1.1]) for (const yaw of [-7, 0, 7]) {
        const hit = audit(world, { ...site, speed: site.speed * fraction }, 9.81, yaw)
        assert.ok(hit.normal > 0 && hit.efh < 2.5, `${seed} ${site.id} at ${fraction}, ${yaw}°: ${hit.efh} m`)
        worst = Math.max(worst, hit.efh)
      }
    }
  }
  t.diagnostic(`Largest equivalent fall height: ${worst} m`)
})

test('the actual skier rides the cliff, cornice and both walls from their map run-ins', () => {
  for (const seed of [1949, 1, 2, 44, 89, 342, 7548, 810021, 402177]) {
    for (const id of ['big-cliff', 'cornice', 'wind-wall', 'quarter']) {
      const spec = line(id, seed), sim = new Simulation(spec.terrain, spec.drop), u = neutral()
      let peak = 0
      while (sim.s.tick < HZ * 6 && sim.s.impactTick < 0) {
        const s = sim.step(u)
        peak = Math.max(peak, s.pressure)
      }
      assert.ok(peak < 4 && sim.s.lastAir > (id === 'cornice' ? 1 : 1.7), `${id} seed ${seed}`)
      assert.equal(sim.s.landing, 'clean', `${id} seed ${seed}`)
    }
  }
})

test('the three tables link from one drop, without speed resets', t => {
  const spec = parkLine(new Mountain(1949))
  const sim = new Simulation(spec.terrain, spec.drop), u = neutral(), landings = []
  for (let i = 0; i < 35 * HZ && sim.s.p.z < 4250; i++) {
    const s = sim.step(spec.steer(sim.s, sim.config, u))
    if (s.impactTick === s.tick) landings.push({ z: s.p.z, duration: s.lastAir, efh: s.efh, result: s.landing })
  }
  t.diagnostic(JSON.stringify(landings))
  assert.ok(sim.s.p.z >= 4250 && sim.s.falls === 0)
  assert.equal(landings.length, 3)
  landings.forEach((hit, i) => {
    const lip = 3735 + i * 210
    assert.ok(hit.z > lip + 20 && hit.z < lip + 60 && hit.duration > 1.8 && hit.result === 'clean')
  })
})

test('twenty minute descent and randomized contact soak', t => {
  const stats = soak()
  t.diagnostic(JSON.stringify(stats))
  assert.ok(stats.pilotTime >= 240 && stats.pilotTime <= 480)
  assert.ok(stats.randomTicks > 600 * HZ && stats.flights > 15 && stats.falls > 0)
  assert.ok(stats.falls === stats.recoveries && stats.worstRecovery < 2)
  assert.ok(stats.minHeight > 0 && stats.maxGap < .03)
  assert.ok(stats.maxGain < 1 && stats.maxForwardJump < .34)
})
