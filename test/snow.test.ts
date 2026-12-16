import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { Session } from '../src/session.ts'
import { slope } from '../src/terrain.ts'

test('the powder bed retains the passing ski, rewinds its groove and cuts it identically on replay', () => {
  const ride = new Session(slope(14, 'powder'), { x: 0, z: 0, speed: 12 })
  const u = neutral(), snow = ride.sim.snow
  const sample = () => ride.sim.snow.depth(-.2, 22)
  const tick = () => ride.advance(u)
  for (let i = 0; i < HZ * 3; i++) tick()
  const depth = sample()
  assert.ok(depth > .075 && snow.depth(1, 22) === 0)
  while (ride.state.p.z > 15) ride.advance(u, true)
  assert.equal(sample(), 0)
  while (ride.state.tick < HZ * 3) tick()
  assert.equal(sample(), depth)
  ride.replay()
  while (!ride.ended) tick()
  assert.equal(sample(), depth)
})

test('a slash brushes a wider swath than a straight ski', () => {
  function width(twist: number) {
    const ride = new Session(slope(6), { x: 0, z: 0, speed: 14 })
    const u = { ...neutral(), twist }
    for (let i = 0; i < HZ; i++) ride.advance(u)
    let count = 0
    for (let x = -2; x <= 4; x += 1 / 16) {
      const tile = ride.sim.snow.tile(Math.floor(x / 8), 0)
      if (tile && tile.pixels[80 * 128 + ((x * 16) & 127)] > 255) count++
    }
    return count / 16
  }
  assert.ok(width(.81) > 2 * width(0))
})
