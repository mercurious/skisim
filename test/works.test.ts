import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ, type Surface } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { line } from '../src/lines.ts'
import { Simulation } from '../src/sim.ts'
import { slope, support } from '../src/terrain.ts'
import { deckHeight, roadZ } from '../src/works.ts'

test('timber, tube, step and roof approaches support the boots and feed back into snow', () => {
  for (const name of ['rail', 'box', 'steps', 'lodge', 'shoreline']) {
    const spec = line(name), sim = new Simulation(spec.terrain, spec.drop), u = neutral()
    let onDeck = 0, touched = false, landed = false
    for (let i = 0; i < HZ * 6; i++) {
      const s = sim.step(u)
      if (s.platform >= 0 && s.mode === 'snow') {
        onDeck++
        const deck = spec.terrain.works!.decks[s.platform]
        assert.ok(Math.abs(s.ground - deckHeight(deck, s.p.x, s.p.z)) < .001)
        assert.equal(s.snow, name === 'rail' ? 'metal' : 'wood')
        assert.ok(s.height > .3 && s.height < 1.15)
        touched = true
      } else if (touched && s.mode === 'snow' && s.platform < 0) landed = true
    }
    assert.ok(onDeck > .45 * HZ && landed && sim.s.falls === 0, name)
  }
})

test('street and bridge at the same plan coordinate are separate rideable layers', () => {
  for (const name of ['road', 'tunnel']) {
    const spec = line(name), sim = new Simulation(spec.terrain, spec.drop), u = neutral()
    const top = support(spec.terrain, 0, roadZ, Infinity)
    const low = support(spec.terrain, 0, roadZ, top.h - 2)
    assert.ok(top.h - low.h > 4 && top.kind === 'asphalt' && low.kind === 'groom')
    let middle = 0
    for (let i = 0; i < HZ * 4; i++) {
      const s = sim.step(u)
      if (Math.hypot(s.p.x, s.p.z - roadZ) < 2) {
        middle++
        assert.equal(s.platform, name === 'road' ? top.platform : -1)
        assert.ok(name === 'road' ? s.p.y > top.h : s.p.y < top.h - 2)
      }
    }
    assert.ok(middle > 40 && sim.s.falls === 0)
  }
})

test('rock and rubble brake harder than grass, lake and metal cannot hold a carve', () => {
  function pass(snow: Surface, edge = 0) {
    const sim = new Simulation(slope(0, snow), { x: 0, z: 0, speed: 14 })
    const u = { ...neutral(), edge }
    for (let i = 0; i < HZ; i++) sim.step(u)
    return sim.s
  }
  const speed = (kind: Surface) => pass(kind).speed
  assert.ok(speed('rock') < speed('scree') && speed('scree') < speed('dirt') && speed('dirt') < speed('grass'))
  assert.ok(speed('slush') < speed('corn') && speed('corn') < speed('groom') && speed('groom') < speed('metal'))
  const turn = pass('groom', .85).p.x
  for (const kind of ['lake', 'metal', 'wood'] as const) assert.ok(pass(kind, .85).p.x < .19 * turn)
})
