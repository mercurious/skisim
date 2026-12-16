import type { Surface } from './config.ts'
import { DEG, clamp, hash, smooth, unit, v, type Vec } from './math.ts'
import type { Takeoff } from './shaping.ts'
import type { Terrain } from './terrain.ts'

export type DeckType = 'rail' | 'box' | 'roof' | 'stairs' | 'road'
export interface Deck {
  id: number, name: string, type: DeckType, x: number, start: number, end: number, half: number,
  top: number, slope: number, bank: number, crown: number, material: Surface, seed: number, linked: boolean
}
export const roadZ = 5282, bridgeSpan = 13, roofX = -22, stairsX = 23, railX = -37, boxX = 24

// The same local profile is used for support, wall clearance, the camera,
// and the vertices of the cap. For steps the skis bridge adjacent nosings.
export function deckHeight(d: Deck, x: number, z: number) {
  const ridge = Math.max(0, Math.abs(x - d.x) - d.crown)
  return d.top - (z - d.start) * d.slope - ridge * d.bank
}
export function deckNormal(d: Deck, x: number) {
  const a = x - d.x
  return unit(v(Math.sign(a) * d.bank * smooth(d.crown - .07, d.crown + .07, Math.abs(a)), 1, d.slope))
}
export function floorAt(t: Terrain, x: number, z: number, platform: number) {
  return platform < 0 ? t.height(x, z) : deckHeight(t.works!.decks[platform], x, z)
}
export function lakeEdge(x: number, z: number) {
  const a = (x + 8 * Math.sin(z * .044)) / 293, b = (z - 5766 + 15 * Math.sin(x * .037)) / 214
  return a * a * (1 + .12 * Math.cos(z * .074)) + b * b * (1 + .07 * Math.sin(x * .11))
}
export class Works {
  decks: Deck[] = []
  takeoffs: Takeoff[] = []
  private bins = new Map<number, Deck[]>()
  private ramps: Deck[] = []
  bridge: Deck
  towers: Vec[] = []
  constructor(t: Terrain) {
    const add = (type: DeckType, name: string, x: number, z: number, length: number, half: number, lift: number,
      grade: number, linked: boolean, bank = 0, crown = 0) => {
      const id = this.decks.length, top = t.height(x, z) + lift, end = z + length
      const deck: Deck = { id, type, name, x, start: z, end, half, top, slope: grade, bank, crown,
        material: type === 'road' ? 'asphalt' : type === 'rail' ? 'metal' : 'wood', seed: (hash(id, 24, t.seed) * 1e7) | 0, linked }
      this.decks.push(deck)
      for (let j = Math.floor(z / 32); j <= Math.floor(end / 32); j++) {
        if (!this.bins.has(j)) this.bins.set(j, [])
        this.bins.get(j)!.push(deck)
      }
      if (linked) {
        this.ramps.push(deck)
        if (type !== 'stairs' && type !== 'road') this.takeoffs.push({ id: name, type, x, z: end, alongX: false,
          speed: type === 'roof' ? 13 : 15, pitch: -Math.atan(grade) / DEG, width: half * 2,
          drop: deckHeight(deck, x, end) - t.height(x, end), landing: 0, surface: deck.material, deck: id })
      }
      return deck
    }
    const grade = (x: number, z: number, length: number) => (t.height(x, z) - t.height(x, z + length)) / length
    for (let z = 2740; z <= 4315; z += 105) this.towers.push(v(-110, t.height(-110, z), z))
    for (let i = 0; i < 4; i++) {
      const z = 3719 + i * 127
      const len = 11 + (i % 2) * 5
      add('rail', `rail-${i + 1}`, railX, z, len, .301, .62, grade(railX, z, len), true)
      add('box', `box-${i + 1}`, boxX, z + 43, len + 2, .88, .53, grade(boxX, z + 43, len + 2), true)
    }
    this.bridge = add('road', 'stone-bridge', 0, roadZ - 4.1, 8.2, bridgeSpan, 4.8, .025, true)
    add('roof', 'lodge', roofX, 5112, 19, 6.4, 5.4, .171, true, .39, 1.16)
    add('roof', 'boathouse', 26, 5404, 18, 7.1, 5.5, .175, true, .35, 1.5)
    add('stairs', 'steps', stairsX, 5164, 10.8, 2.6, 2.42, .349, true)
    for (let row = 0; row < 11; row++) {
      const z = 5065 + row * 40
      if (Math.abs(z - roadZ) < 36) continue
      for (let column = -5; column <= 5; column++) {
        if (!column) continue
        const a = hash(column, row, t.seed), b = hash(row, column, t.seed + 27)
        if (a < .18 || (Math.abs(column) === 1 && z < 5210) || (column === 1 && z > 5340)) continue
        const x = column * 24 + 7 * (b - .5), start = z + 13 * (a - .5)
        const w = 4.2 + 3.1 * a, depth = 9 + 9 * b
        add('roof', `hut-${row}-${column}`, x, start, depth, w, 5.7 + 2.85 * (a > .67 ? 1 : 0), .055 + .06 * b, false, .43, .12)
      }
    }
  }
  tower(z: number) {
    const i = Math.round((z - this.towers[0].z) / 105)
    return this.towers[i] as Vec | undefined
  }
  packed(x: number, z: number) {
    if (z < 3690 || z > 5500 || Math.abs(x) > 51) return false
    for (const d of this.ramps) {
      if (d.type === 'road') continue
      if (z > d.start - 48 && z < d.end + 54 && Math.abs(x - d.x) < d.half + 3.5) return true
    }
    return false
  }
  // Snow approaches and receiving banks. Never fill the void under a bridge.
  earth(x: number, z: number, h: number) {
    if (z < 3690 || z > 5500 || Math.abs(x) > 90) return h
    if (Math.abs(z - roadZ) < 19) {
      const shoulder = smooth(19, 4.1, Math.abs(z - roadZ))
      const abutment = smooth(bridgeSpan - 4.5, bridgeSpan, Math.abs(x)) * smooth(90, 33, Math.abs(x))
      const pavement = deckHeight(this.bridge, x, z)
      h += (pavement - h) * abutment * shoulder
    }
    for (const d of this.ramps) {
      if (d.type === 'road') continue
      const dx = Math.abs(x - d.x)
      const roof = d.type === 'roof', stairs = d.type === 'stairs'
      const w = roof ? 4.4 : stairs ? 2.6 : 1.04
      const across = smooth(w + (roof ? 6 : 2.3), w * .82, dx)
      if (across <= 0) continue
      const lead = roof ? 37 : stairs ? 21 : 9.5
      const approach = smooth(d.start - lead, d.start - .34, z) * smooth(d.start + 1.84, d.start, z)
      const top = deckHeight(d, x, z)
      h += (top - h) * across * approach
      if (roof) {
        const behind = smooth(d.end - 3.6, d.end, z) * smooth(d.end + 49, d.end + 12, z)
        h += (top - .85 - h) * across * behind
      }
    }
    return h
  }
  surface(x: number, z: number, y: number, platform: number) {
    const decks = this.bins.get(Math.floor(z / 32))
    if (!decks) return
    for (const d of decks) {
      if (Math.abs(x - d.x) > d.half || z < d.start || z > d.end) continue
      // A deck can catch descending skis and support skis already riding it,
      // but it cannot pull somebody up from the street through a roof.
      if (d.id === platform || deckHeight(d, x, z) <= y + .3) return d
    }
  }
  wall(p: Vec, platform: number) {
    const decks = this.bins.get(Math.floor(p.z / 32))
    if (!decks) return
    for (const d of decks) {
      if (d.type !== 'roof' || d.id === platform) continue
      const x = p.x - d.x, z = p.z - (d.start + d.end) * .5
      const half = (d.end - d.start) * .5
      if (Math.abs(x) >= d.half - .15 || Math.abs(z) >= half - .15) continue
      if (p.y >= deckHeight(d, p.x, p.z) - .05) continue
      const dx = d.half - .15 - Math.abs(x), dz = half - .15 - Math.abs(z)
      return dx < dz ? { n: v(Math.sign(x) || 1), depth: dx } : { n: v(0, 0, Math.sign(z) || 1), depth: dz }
    }
  }
  lens(eye: Vec, skier: Vec) {
    const d = this.bridge
    if (Math.abs(eye.x) >= bridgeSpan || Math.abs(eye.z - roadZ) > 9) return
    const underside = deckHeight(d, eye.x, eye.z) - .92
    if (skier.y >= underside) return
    const amount = smooth(9, 4.15, Math.abs(eye.z - roadZ))
    eye.y += Math.min(0, underside - eye.y) * amount
  }
  nearest(x: number, z: number) {
    let dist = 12, side = 0
    const tower = this.tower(z)
    if (tower && Math.abs(x - tower.x) < 12) {
      dist = Math.hypot(tower.x - x, tower.z - z)
      side = Math.sign(tower.x - x)
    }
    if (z < 3680 || z > 5500) return { dist, side }
    for (const d of this.decks) {
      if (z < d.start - 12 || z > d.end + 12) continue
      const dx = Math.max(0, Math.abs(x - d.x) - d.half), dz = z - clamp(z, d.start, d.end)
      const gap = Math.hypot(dx, dz)
      if (gap < dist) { dist = gap; side = Math.sign(d.x - x) }
    }
    return { dist, side }
  }
}
