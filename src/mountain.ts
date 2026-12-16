import type { Surface } from './config.ts';
import { easement, parkGrade } from './features.ts';
import { DEG, hash, mix, random, smooth, TAU } from './math.ts';
import { coverage, shape, type Patch, type Shape, type Takeoff } from './shaping.ts';
import type { Terrain } from './terrain.ts';
import { Works, lakeEdge, roadZ } from './works.ts'

export const vertical = 2000, bottom = 5600, parkX = -82, limit = 460
export const zones = [
  { z: 0, name: 'Summit ridge' }, { z: 198, name: 'North face' }, { z: 705, name: 'Lee bowls' },
  { z: 1140, name: 'Wind gully' }, { z: 1390, name: 'Pillows' }, { z: 1780, name: 'Fir glades' },
  { z: 2650, name: 'Long piste' }, { z: 3650, name: 'Terrain park' }, { z: 4320, name: 'Spring fields' },
  { z: 5070, name: 'Village' }, { z: bottom, name: 'Frozen lake' },
]
const keyframes = [
  [0, 10.5, 0], [62, 17, 67], [190, 41, 155], [686, 24, 168], [1290, 21, 142], [1750, 22, 136],
  [2620, 17, 148], [3600, 13, 120], [4290, 13.5, 142], [5050, 7.8, 180], [5530, 0, 140],
]
const empty: Patch[] = []

function ridge(x: number, z: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(z), a = smooth(0, 1, x - i), b = smooth(0, 1, z - j)
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), a), mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), a), b)
}

interface Row {
  z: number, center: number, alt: number, ice: number, steep: number, bowls: number, glade: number,
  pillows: number, groom: number, relief: number, axis: number, undulation: number, shore: number
}
export class Mountain implements Terrain {
  seed: number
  private phase: number[]
  private gradients: number[]
  private scale = 1
  private cache?: Row
  private buckets = new Map<number, Patch[]>()
  takeoffs: Takeoff[] = []
  works: Works
  constructor(seed: number) {
    this.seed = seed
    const rng = random(seed)
    this.phase = Array.from({ length: 12 }, () => rng() * TAU)
    this.gradients = keyframes.map(([, pitch], i) => Math.tan((pitch + (i > 1 && i < 7 ? (rng() - .5) * 3.6 : 0)) * DEG))
    // Keep the shaped park's inrun grade independent of upper-mountain noise.
    // The integral weight of a grade between symmetric easements is their span.
    const index = keyframes.findIndex(([z]) => z === 3600)
    const span = keyframes[index + 1][0] - keyframes[index][0]
    this.scale = (vertical - parkGrade * span) / (this.fall(bottom) - this.gradients[index] * span)
    this.gradients[index] = parkGrade / this.scale
    this.build(rng)
    this.works = new Works(this)
    this.takeoffs.push(...this.works.takeoffs)
  }
  private fall(z: number) {
    let h = z * this.gradients[0]
    for (let i = 1; i < keyframes.length; i++) {
      const [at, , width] = keyframes[i]
      const d = z - at + width * .5
      if (d <= 0) break
      h += (this.gradients[i] - this.gradients[i - 1]) * easement(d, width)
    }
    return h * this.scale
  }
  datum(z: number) { return vertical - this.fall(z) }
  center(z: number) {
    const p = this.phase
    const meander = 36 * Math.sin(.0035 * z + p[0]) + 15 * Math.sin(.0078 * z + p[1]) + 5.4 * Math.sin(z * .019 + p[2])
    return meander * smooth(-15, 245, z) * smooth(3590, 3070, z) + 17 * Math.sin(.0057 * z + p[3]) * smooth(4250, 4570, z) * smooth(5060, 4720, z)
  }
  grade(z: number) { return (this.fall(z + 2) - this.fall(z - 2)) / 4 }
  private row(z: number): Row {
    if (this.cache?.z === z) return this.cache
    const p = this.phase
    const alt = this.datum(z) - .96 * easement(-z - 18, 84)
    const center = this.center(z)
    const steep = smooth(54, 230, z) * smooth(850, 595, z)
    const bowls = smooth(520, 850, z) * smooth(1800, 1395, z)
    const glade = smooth(1400, 1830, z) * smooth(3150, 2480, z)
    const groom = smooth(2220, 2670, z)
    const ice = smooth(400, 40, z)
    const pillows = smooth(1280, 1430, z) * smooth(1800, 1660, z)
    const axis = 16 * Math.sin(z * .011 + p[4]) + 4.8 * Math.sin(z * .034 + p[2])
    const undulation = .81 * Math.sin(z * .035 + p[8]) + .29 * Math.cos(z * .072 + p[11])
    const relief = 19 * Math.sin(z * .009 + p[3]) + 4.2 * Math.cos(z * .028 + p[7])
    const shore = smooth(5570, 5270, z)
    return this.cache = { z, center, alt, ice, steep, bowls, glade, pillows, groom, relief, axis, undulation, shore }
  }
  private natural(x: number, z: number, r: Row) {
    const p = this.phase, across = x - r.center, width = Math.abs(across)
    const outside = smooth(11, 60, width)
    const side = smooth(49, 380, width)
    const plain = r.shore
    const ascent = smooth(310, 1370, Math.abs(x))
    const fold = Math.sin(.0305 * x + .008 * z + p[5])
    let h = r.alt + plain * r.undulation * (1 - .86 * r.groom)
    // Longitudinal spines are advected down the face. Inside the lee channel the
    // amplitude decays, so a cautious downhill line stays viable on every seed.
    if (outside && plain) {
      const u = x + r.axis
      const crest = Math.cos(.054 * u + p[0]) * .5 + .5
      const spine = crest ** 3 * 28 - 7 + 5.8 * Math.cos(.125 * u + p[6])
      const swale = (1 - Math.cos(across * .034)) * 7.7 + 4.4 * fold + 3.7 * Math.sin(.013 * z + x * .035)
      const trees = Math.sin(u * .094 + p[10]) * 2.7 + Math.cos(x * .18 - z * .063) * .69
      let relief = r.steep * spine + r.bowls * swale + r.glade * trees
      relief += (1 - r.groom) * 1.42 * Math.sin(.22 * x + .011 * z + p[6]) + r.groom * 2.45 * fold
      relief -= r.ice * (smooth(10, 93, width) * 23 + 4.6 * Math.sin(.119 * x + p[8]))
      relief += side * (r.relief + 13 * Math.sin(.012 * u + p[6]))
      if (r.pillows) {
        const bumps = Math.max(0, .5 + .5 * Math.cos(.62 * x + .185 * z + p[3]) * Math.sin(.52 * z))
        relief += r.pillows * bumps ** 3 * 1.09
      }
      h += outside * plain * relief
    }
    if (z > 930 && z < 1440) {
      const gully = Math.abs(x + 121 + 13 * Math.sin(z * .016 + p[0]))
      const bank = 8.6 * smooth(4, 21, gully) - 5.2
      h += bank * smooth(47, 22, gully) * smooth(930, 1050, z) * smooth(1440, 1310, z)
    }
    if (z > 2510 && z < 3620) {
      const bump = smooth(24, 41, width) * smooth(103, 66, width) * smooth(2510, 2620, z) * smooth(3620, 3470, z)
      if (bump) h += bump * .26 * (Math.sin(x * .99 + z * .63) * Math.cos(z * .83) + .35 * Math.sin(1.03 * z - .5 * x))
    }
    if (z > 3500 && z < 4370) {
      const inrun = smooth(34, 15, Math.abs(x - parkX)) * smooth(3500, 3650, z) * smooth(4370, 4270, z)
      h = mix(h, r.alt, inrun)
    }
    if (ascent || z > 5930) {
      const wall = Math.max(ascent, smooth(6010, 7860, z))
      const a = ridge(x * .0023, z * .0024, this.seed), b = ridge(x * .006, z * .006, this.seed + 7)
      const crag = 290 + 730 * a + 296 * (1 - Math.abs(2 * b - 1)) + 118 * ridge(x * .018, z * .017, this.seed + 9)
      h += wall * crag * smooth(2780, 1380, Math.abs(x)) * (.51 + .49 * smooth(0, 1580, z))
    }
    return h
  }
  height(x: number, z: number) {
    const r = this.row(z)
    let h = this.natural(x, z, r)
    if (z > 5480 && z < 6070) {
      const shore = smooth(.985, 1.26, lakeEdge(x, z))
      h = shore * (h + smooth(5480, 5570, z) * smooth(6070, 5990, z) * (1.8 + .65 * Math.sin(.073 * x + .034 * z)))
    }
    const patches = this.buckets.get(Math.floor(z / 64)) ?? empty
    for (const f of patches) {
      const w = coverage(f, x, z)
      if (w === 0) continue
      const d = f.side ? x - f.x : z - f.z - f.cant * (x - f.x)
      const lift = f.side ? this.datum(z) - this.datum(f.z) : 0
      h = mix(h, f.profile(d) + lift, w)
    }
    return this.works?.earth(x, z, h) ?? h
  }
  kind(x: number, z: number, h: number, dx: number, dz: number): Surface {
    const pitch = dx * dx + dz * dz
    if (pitch > 5.3 && h > 80) return 'rock'
    const patches = this.buckets.get(Math.floor(z / 64)) ?? empty
    for (const f of patches) if (coverage(f, x, z) > .48) return f.surface
    const r = this.row(z), edge = x - r.center, w = Math.abs(edge)
    const wind = .57 * Math.cos(.065 * x + .008 * z + this.phase[1]) + .32 * Math.sin(x * .021 - .045 * z + this.phase[4])
    const aspect = dx * .68 - .42 * dz + wind
    if (pitch > 1.75 && h > 80) return 'rock'
    if (z > 5480 && z < 6070 && lakeEdge(x, z) < 1.02) return 'lake'
    if (Math.abs(z - roadZ) <= 4.1 && Math.abs(x) > 12.9 && Math.abs(x) < 248) return 'asphalt'
    if (Math.abs(z - roadZ) < 17 && w < 8) return 'groom'
    if (this.works?.packed(x, z)) return z > 4650 ? 'corn' : 'groom'
    if (z > 2560 && z < 4370 && (w < 23 + wind * 4 || Math.abs(x - 134) < 19 || (z > 3500 && Math.abs(x + 82) < 18))) return 'groom'
    if (h < 192 && z > 4160) {
      const line = h + 44 * wind - 18 * dx
      const ribbon = w < 16 + 6 * wind && z < bottom
      if (ribbon && z > 4940) return 'corn'
      if (ribbon || line > 110) return line > 147 ? 'corn' : 'slush'
      if (pitch > .45) return 'scree'
      if (wind < -.54 || h < 14) return 'dirt'
      return wind < -.24 ? 'scree' : 'grass'
    }
    if (z > 4310) return 'corn'
    if (h > 1920 && aspect + .39 * Math.sin(.18 * z + .08 * x) > .23 && (z > 24 || w > 14)) return 'ice'
    if (h > 1975) return 'crust'
    if (h > 1550 && (aspect > .94 || pitch > 1.28)) return 'ice'
    if (r.glade > .7 && w > 18) return wind > .69 ? 'chop' : 'powder'
    if (r.groom > .82) return aspect > .44 ? 'chop' : 'crust'
    if (r.bowls > .23 || aspect < .47) return 'powder'
    return aspect > .74 ? 'crust' : 'chop'
  }
  cleared(x: number, z: number) {
    if (z < 1510 || z > 6590) return true
    if (z > 4780) {
      if (z > 5440 && lakeEdge(x, z) < 1.25) return true
      if (Math.abs(x) < 136 && z < 5535) return true
      if (Math.abs(z - roadZ) < 9) return true
    }
    if (z > 3520 && z < 4350 && x > -108 && x < 123) return true
    const w = Math.abs(x - this.center(z))
    if (w < (z < 2520 ? 11.5 : 25) || (z > 2510 && Math.abs(x - 134) < 20)) return true
    for (const p of this.buckets.get(Math.floor(z / 64)) ?? empty) {
      if (coverage(p, x, z) > .09) return true
    }
    return false
  }
  private build(rng: () => number) {
    const add = (id: string, spec: Shape) => {
      const f = shape(this, id, spec)
      this.takeoffs.push(...f.takeoffs)
      const span = f.half + f.feather
      const from = f.z + (f.side ? -span : f.start - span * Math.abs(f.cant))
      const to = f.z + (f.side ? span : f.end + span * Math.abs(f.cant))
      for (let i = Math.floor(from / 64); i <= Math.floor(to / 64); i++) {
        if (!this.buckets.has(i)) this.buckets.set(i, [])
        this.buckets.get(i)!.push(f)
      }
    }
    const offset = (width: number) => (rng() * 2 - 1) * width
    add('ridge', { type: 'cornice', x: -54 + offset(8), z: 92, width: 46, speed: 13, pitch: -5, grade: this.grade(92), drop: 5, surface: 'crust' })
    add('east-cornice', { type: 'cornice', x: 95 + offset(9), z: 137, width: 53, speed: 15, pitch: -9, grade: this.grade(137), drop: 7, surface: 'powder' })
    for (let i = 0; i < 6; i++) {
      const z = 285 + Math.floor(i / 2) * 149 + offset(13)
      const x = (i % 2 === 0 ? -1 : 1) * (108 + rng() * 76)
      add(`band-${i + 1}`, { type: 'cliff', x, z, width: 47 + 27 * rng(), speed: 15 + i * .82,
        pitch: -11 - 5 * rng(), grade: this.grade(z), drop: 5 + i * 3, surface: 'powder' })
    }
    for (let i = 0; i < 5; i++) {
      const z = 764 + i * 113 + offset(18)
      const x = i === 1 ? this.center(z) : (i % 2 ? 85 : -64) + offset(21)
      add(`drift-${i + 1}`, { type: 'wind lip', x, z, width: 18 + 16 * rng(), speed: 15.5 + rng() * 2,
        pitch: 4 + 3 * rng(), grade: this.grade(z), drop: .86, surface: 'powder' })
    }
    add('wind-wall', { type: 'quarter', x: 143, z: 1180 + offset(16), width: 42, speed: 9.6, pitch: 58, grade: 0, drop: .66, side: true, surface: 'powder' })
    for (let i = 0; i < 9; i++) {
      const z = 1414 + 103 * Math.floor(i / 3) + offset(11)
      const x = [-146, -71, 95][i % 3] + offset(9)
      add(`pillow-${i + 1}`, { type: 'pillow', x, z, width: 14 + rng() * 6, speed: 11.5, pitch: -4,
        grade: this.grade(z), drop: 1.65 + rng() * 1.26, surface: 'powder' })
    }
    for (const z of [1940, 2310]) add(`glade-${z}`, { type: 'wind lip', x: this.center(z) + (z < 2000 ? 52 : -62), z,
      width: 15, speed: 15.5, pitch: 5, grade: this.grade(z), drop: 1.25, surface: 'powder' })
    for (const z of [2760, 3230]) add(`rollers-${z}`, { type: 'roller', x: this.center(z), z, width: 42, speed: 18.5,
      pitch: 0, grade: this.grade(z), drop: .54, surface: 'groom', count: 5 })
    for (const z of [3005, 3455]) add(`crossing-${z}`, { type: 'cat track', x: this.center(z), z, width: 118, speed: 17.5,
      pitch: -2, grade: this.grade(z), drop: .66, cant: .098, surface: 'groom' })
    for (const [z, speed] of [[3735, 16], [3945, 18.5], [4155, 19.65]]) add(`table-${z}`, { type: 'table', x: parkX, z, width: 14, speed,
      pitch: 25, grade: this.grade(z), drop: 1.02, surface: 'groom' })
    add('park-wall', { type: 'quarter', x: 63, z: 3890, width: 48, speed: 9.8, pitch: 60, grade: 0, drop: .42, side: true, surface: 'groom' })
  }
}
