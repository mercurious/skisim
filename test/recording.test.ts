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
