import { DT, type Settings } from './config.ts'
import { neutral, type Intent } from './control.ts'
import { DEG, TAU, smooth } from './math.ts'
import { pilot } from './pilot.ts'
import { Mountain } from './mountain.ts'
import { descent, parkLine, dropAt } from './descent.ts'
import { cliffRange, takeoffRange } from './features.ts'
import { airInput, throws, under } from './sets.ts'
import { boxX, railX, roadZ, roofX, stairsX } from './works.ts'
import type { Drop, State } from './sim.ts'
import { range, slope, wave, type Terrain } from './terrain.ts'

export interface LineSpec {
  label: string
  terrain: Terrain
  drop: Drop
  steer: (s: State, c: Settings, out: Intent) => Intent
}
export function line(name: string, seed = 1949): LineSpec {
  if (name === 'cornice' || name === 'big-cliff' || name === 'quarter' || name === 'wind-wall') {
    const terrain = new Mountain(seed)
    const id = name === 'cornice' ? 'ridge' : name === 'big-cliff' ? 'band-6' : name === 'quarter' ? 'park-wall' : name
    const site = terrain.takeoffs.find(f => f.id === id)!
    const wind = name === 'wind-wall'
    const drop = site.alongX
      ? { x: site.x - 20, z: site.z, yaw: DEG * (wind ? 121 : 108), speed: wind ? 20.5 : 18.5 }
      : { x: site.x, z: site.z - 25, speed: name === 'cornice' ? 12 : 14.5 }
    return { label: name, terrain, drop, steer: (_, __, out) => out }
  }
  const spots: Record<string, Drop> = {
    rail: { x: railX, z: 3700, speed: 13.5 }, box: { x: boxX, z: 3745, speed: 13.9 },
    lodge: { x: roofX, z: 5073, speed: 16 }, steps: { x: stairsX, z: 5140, speed: 13 },
    tunnel: { x: 0, z: roadZ - 36, speed: 14.6 }, road: { x: -30, z: roadZ, speed: 18.6, yaw: Math.PI / 2 },
    shoreline: { x: 26, z: 5366, speed: 15.5 },
  }
  if (Object.hasOwn(spots, name)) {
    return { label: name, terrain: new Mountain(seed), drop: spots[name], steer: (_, __, out) => out }
  }
  const mountainLines: Record<string, number> = { mountain: 0, ridge: 0, face: 184, bowl: 731, gully: 1030, pillows: 1380,
    glades: 1846, piste: 2665, park: 3695, corn: 4316, village: 5050, lake: 5520 }
  if (Object.hasOwn(mountainLines, name)) {
    const m = new Mountain(seed), z = mountainLines[name]
    if (name === 'park') return parkLine(m)
    if (!z) return descent(m)
    const x = name === 'gully' ? -121 : name === 'pillows' ? -72 : m.center(z)
    return descent(m, { ...dropAt(m, x, z), speed: 14.7 })
  }
  if (name === 'nose' || name === 'tail') {
    const m = new Mountain(seed)
    return { label: 'Piste press', terrain: m, drop: { x: m.center(2665), z: 2665, speed: 14.7 }, steer(s, _, out) {
      const sec = s.tick * DT
      out.fore = (name === 'nose' ? 1 : -1) * smooth(.42, .75, sec) * smooth(2.36, 2.2, sec)
      out.twist = .95 * smooth(.62, .91, sec) * smooth(2.28, 2.04, sec)
      return out
    } }
  }
  const t = range(seed)
  const lane = (label: string, x: number, speed: number, terrain = t): LineSpec => ({
    label, terrain, drop: { x, z: 0, speed },
    steer: (s, c, out) => pilot(s, c, { center: x, width: 5.3, period: 5.28, targetSpeed: 16 }, out),
  })
  const key = name.replace(/-short$/, '')
  if (Object.hasOwn(throws, key)) {
    const plan = name === key ? throws[key] : { ...throws[key], ...under[key] }
    return {
      label: '20 m table', terrain: takeoffRange(seed),
      drop: { x: 0, z: -40, speed: plan.speed, switch: plan.backwards },
      steer: (s, _, out) => airInput(s, plan, out),
    }
  }
  switch (name) {
    case 'cliff':
    case 'flat':
      return { label: 'Six metre drop', terrain: cliffRange(6, name === 'flat' ? 0 : 35, 'groom', 12, seed),
        drop: { x: 0, z: -12, speed: 12.5 }, steer: (_, __, out) => out }
    case 'powder': return lane('Powder field', -52, 12)
    case 'ice': return lane('Scoured ice', 102, 12)
    case 'rollers': return { ...lane('Roller line', 55, 14.5, range(seed, 5)), steer(s, _, out) {
      const phase = (s.p.z - wave.start) * TAU / wave.period
      out.flex = .48 + .41 * Math.sin(phase - .65)
      return out
    } }
    case 'carve': return { ...lane('Carve study', 0, 12.3, slope(3.8)), steer(s, _, out) {
      const time = s.tick * DT
      out.edge = .7 * Math.tanh(2.45 * Math.sin(time * TAU / 4.2 + .96))
      return out
    } }
    case 'smear': return { ...lane('Slash study', 0, 15), steer(s, c, out) {
      pilot(s, c, undefined, out)
      const phase = s.tick * DT % 4.9
      out.twist = .94 * smooth(1.1, 1.49, phase) * smooth(2.35, 1.68, phase)
      return out
    } }
    case 'linked': return { ...lane('Linked turns', 0, 14, slope(9)), steer(s, _, out = neutral()) {
      out.edge = .89 * Math.sin(s.tick * DT * TAU / 4)
      return out
    } }
    default: return lane('Groomed piste', 0, 1.2)
  }
}
