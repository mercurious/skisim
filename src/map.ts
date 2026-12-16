import { Mountain, bottom, limit, zones } from './mountain.ts'
import { clamp } from './math.ts'
import { descent, dropAt, parkLine } from './descent.ts'
import { line, type LineSpec } from './lines.ts'
import type { State } from './sim.ts'

const width = 384, height = 626, south = bottom + 105
const inset = 10, mapWidth = width - 2 * inset, mapHeight = height - 2 * inset
export class TrailMap {
  private canvas = document.querySelector<HTMLCanvasElement>('#relief')!
  private input = document.querySelector<HTMLInputElement>('#seed')!
  private point = document.querySelector<HTMLOutputElement>('#point')!
  private menu = document.querySelector<HTMLSelectElement>('#zone')!
  private world: Mountain
  private field?: ImageData
  private start: (spec: LineSpec) => void
  private span = south
  private top = 0
  private here?: State
  constructor(seed: number, start: (spec: LineSpec) => void) {
    this.world = new Mountain(seed)
    this.start = start
    this.canvas.width = width; this.canvas.height = height
    this.input.value = String(seed)
    for (const zone of zones) this.menu.add(new Option(zone.name, String(zone.z)))
    const spots = document.createElement('optgroup')
    spots.label = 'Features'
    for (const [key, label] of Object.entries({
      cornice: 'Summit cornice', 'big-cliff': '20 m cliff', 'wind-wall': 'Wind wall', quarter: 'Park quarter-pipe',
      rail: 'Twin rail', box: 'Slide box', lodge: 'Lodge roof', steps: 'Wooden stairs', tunnel: 'Underpass', road: 'Bridge road', shoreline: 'Boathouse',
    })) {
      spots.append(new Option(label, key))
    }
    this.menu.append(spots)
    document.querySelector<HTMLButtonElement>('#toZone')!.onclick = () => {
      const m = this.world, z = Number(this.menu.value)
      if (!Number.isFinite(z)) { this.start(line(this.menu.value, m.seed)); return }
      const x = z === 1390 ? -72 : z === 1140 ? -121 : m.center(z)
      this.start(z === 3650 ? parkLine(m) : descent(m, dropAt(m, x, z)))
    }
    const location = (e: MouseEvent) => {
      const rect = this.canvas.getBoundingClientRect()
      const u = clamp(((e.clientX - rect.left) / rect.width * width - inset) / mapWidth)
      const v = clamp(((e.clientY - rect.top) / rect.height * height - inset) / mapHeight)
      const x = (u * 2 - 1) * limit
      const z = this.top + v * this.span
      return { x, z }
    }
    this.canvas.onpointermove = e => {
      const { x, z } = location(e)
      const zone = zones.findLast(zone => zone.z <= z) ?? zones[0]
      this.point.textContent = `${zone.name} · ${Math.round(this.world.height(x, z))} m`
    }
    this.canvas.onpointerleave = () => { this.point.textContent = 'Pick a point to start there.' }
    this.canvas.onclick = e => {
      const { x, z } = location(e)
      this.start(descent(this.world, dropAt(this.world, x, z)))
    }
    this.canvas.onwheel = e => {
      e.preventDefault()
      const { z } = location(e), t = (z - this.top) / this.span
      this.span = clamp(this.span * Math.exp(e.deltaY * .0024), 720, south)
      this.top = clamp(z - this.span * t, 0, south - this.span)
      this.field = undefined; this.paint()
    }
    this.input.onchange = () => this.change(Math.trunc(this.input.valueAsNumber) || 1)
    document.querySelector<HTMLButtonElement>('#shuffle')!.onclick = () => this.change(crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff)
  }
  private change(seed: number) {
    this.world = new Mountain(seed)
    this.input.value = String(seed)
    this.top = 0; this.span = south; this.field = undefined; this.here = undefined
    this.paint()
  }
  show(s: State, spec: LineSpec) {
    if (spec.terrain instanceof Mountain && this.world.seed !== spec.terrain.seed) this.change(spec.terrain.seed)
    this.here = spec.terrain instanceof Mountain ? s : undefined
    this.menu.value = String(zones.findLast(f => f.z <= (this.here?.p.z || 0))?.z ?? 0)
    this.paint()
  }
  private paint() {
    const ctx = this.canvas.getContext('2d')!, m = this.world
    const tx = (x: number) => inset + mapWidth * (.5 + .5 * x / limit)
    const tz = (z: number) => inset + (z - this.top) / this.span * mapHeight
    const depthAt = (y: number) => this.top + (y - inset) / mapHeight * this.span
    if (!this.field) {
      const field = this.field = new ImageData(width, height)
      const row = new Float32Array(width)
      for (let j = 0; j < height; j++) {
        const z = depthAt(j)
        let prev = 0
        for (let i = 0; i < width; i++) {
          const x = ((i - inset) / mapWidth * 2 - 1) * limit
          const h = m.height(x, z)
          const dx = i === 0 ? 0 : (h - prev) * mapWidth / (2 * limit), dz = j === 0 ? 0 : (h - row[i]) * mapHeight / this.span
          const contour = j > 0 && Math.floor(h / 100) !== Math.floor(row[i] / 100) ? .77 : 1
          const light = clamp((.73 + .54 * dx - .12 * dz) / Math.sqrt(1 + dx * dx + dz * dz), .22, 1.04) * contour
          let rgb = [207, 230, 242]
          if (z > 1510 && z < 4400 && !m.cleared(x, z)) rgb = [94, 155, 156]
          if (h < 150) rgb = [174, 184, 137]
          if (z > 5480 && h < .1) rgb = [105, 171, 214]
          if (z > 5000 && m.works.surface(x, z, Infinity, -1)) rgb = [216, 149, 85]
          const k = (j * width + i) * 4
          field.data[k] = rgb[0] * light; field.data[k + 1] = rgb[1] * light; field.data[k + 2] = rgb[2] * light; field.data[k + 3] = 255
          row[i] = h; prev = h
        }
      }
    }
    ctx.putImageData(this.field, 0, 0)
    ctx.beginPath()
    for (let y = 0; y <= height; y++) ctx.lineTo(tx(m.center(depthAt(y))), y)
    ctx.lineWidth = 2.1; ctx.strokeStyle = '#ea5323'; ctx.stroke()
    ctx.fillStyle = '#10263b'; ctx.strokeStyle = '#f2f9ff'; ctx.lineWidth = 2; ctx.lineJoin = 'round'
    for (const f of m.takeoffs) {
      const x = tx(f.x), y = tz(f.z)
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x - 4.3, y + 3); ctx.lineTo(x + 4.3, y + 3)
      ctx.closePath(); ctx.stroke(); ctx.fill()
    }
    ctx.textAlign = 'left'; ctx.font = '600 13px system-ui'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'
    for (const zone of zones) {
      const y = tz(zone.z)
      if (y < -5 || y > height + 10) continue
      const at = clamp(y + 10, 14, height - 6)
      ctx.strokeStyle = '#10283dce'; ctx.strokeText(zone.name, 10, at)
      ctx.fillStyle = '#f6fbff'; ctx.fillText(zone.name, 10, at)
    }
    if (this.here) {
      ctx.fillStyle = '#ffbf53'; ctx.strokeStyle = '#152a3d'; ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.arc(tx(this.here.p.x), tz(this.here.p.z), 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    }
  }
}
