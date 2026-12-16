import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ } from '../src/config.ts'
import { neutral } from '../src/control.ts'
import { line } from '../src/lines.ts'
import { pack, unpack } from '../src/recording.ts'
import { Clock, Session } from '../src/session.ts'

test('a saved minute on the mountain, including live edits, replays exactly from disk at 30 and 144 Hz', async () => {
  const spec = line('mountain', 76539)
  const session = new Session(spec.terrain, spec.drop)
  const u = neutral()
  for (let i = 0; i < HZ * 60; i++) {
    if (i === HZ * 14) { session.sim.config.ski.sidecut = 18; session.edit() }
    if (i === HZ * 37) { session.sim.config.body.reflex = .63; session.edit() }
    session.advance(spec.steer(session.state, session.sim.config, u))
  }
  const bytes = await pack('mountain', session.run)
  const saved = await unpack(bytes)
  for (const fps of [30, 144]) {
    const world = line(saved.course, saved.run.seed).terrain
    const replay = new Session(world, saved.run.drop), clock = new Clock()
    replay.run = saved.run
    replay.replay()
    for (let i = 0; i < fps * 60; i++) clock.advance(1 / fps, () => replay.advance(u))
    assert.deepEqual(replay.state, session.state)
    assert.deepEqual(replay.sim.config, session.sim.config)
  }
  await assert.rejects(unpack(bytes.slice(0, -21)))
})

test('editing before drop and rewinding across a later adjustment leave the next take reproducible', () => {
  const spec = line('range'), session = new Session(spec.terrain, spec.drop)
  const body = session.sim.config.body
  body.height = .91
  session.edit()
  assert.equal(session.state.height, .91)
  const u = { ...neutral(), edge: .57 }
  for (let i = 0; i < 90; i++) session.advance(u)
  body.mass = 73
  session.edit()
  for (let i = 0; i < 36; i++) session.advance(u)
  session.replay()
  while (!session.ended) session.advance(u)
  assert.equal(body.mass, 73)
  while (session.state.tick > 68) session.advance(u, true)
  assert.equal(body.mass, 90)
  body.mass = 105
  session.edit()
  assert.equal(session.replaying, false)
  for (let i = 0; i < 160; i++) session.advance(u)
  const result = structuredClone(session.state)
  session.replay()
  while (!session.ended) session.advance(u)
  assert.equal(session.sim.config.body.mass, 105)
  assert.deepEqual(session.state, result)
})

test('an invalid optional launch vector never reaches physics', async () => {
  const spec = line('range'), session = new Session(spec.terrain, spec.drop)
  session.advance(neutral())
  const drop = { ...spec.drop, velocity: { x: 0, y: NaN, z: 12 } }
  const bytes = await pack('range', { ...session.run, drop })
  await assert.rejects(unpack(bytes), /incompatible run settings/)
})
