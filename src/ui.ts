import { ranges, type Settings } from './config.ts'
import { DEG } from './math.ts'
import type { State } from './sim.ts'

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const human = (s: string) => s[0].toUpperCase() + s.slice(1).replace(/[A-Z]/g, m => ' ' + m.toLowerCase())
const descriptions: Record<string, string> = {
  fov: 'Follow field of view (°)', povFov: 'POV field of view (°)', steady: 'Steady POV in flight',
  reflex: 'Reflexes · raw to generous', hour: 'Sun · hour', standingCdA: 'Upright drag area (m²)', tuckCdA: 'Tuck drag area (m²)',
  scale: 'Resolution scale', autoScale: 'Adaptive resolution', maxEdge: 'Maximum edge (°)',
  score: 'Generative score · off at zero', drift: 'Snow drift (m/s)', headDip: 'POV downward angle (°)',
  stickCurve: 'Stick curve · linear to quadratic', mouseReturn: 'Pointer return (s)', maxMismatch: 'Mismatch limit (half turns)',
  pulseMs: 'Pulse length (ms)', intervalMs: 'Pulse interval (ms)', leadAngle: 'Follow lead (°)', airDipRelief: 'Air dip relief (°)',
  releaseEdge: 'Release edge (rad)', floatEdge: 'Float edge (rad)', edgeStart: 'Edge start (rad)', edgeCutoff: 'Edge cutoff (rad)',
  fieldStart: 'FOV starts (m/s)', fieldFull: 'Full FOV (m/s)', textureSpeed: 'Full texture (m/s)', switchLook: 'Switch look (°)',
}
const panelNames: Record<string, string> = { help: 'Controls', settings: 'Settings', map: 'Choose a line' }
type TuningGroup = keyof Settings
export class UI {
  private dock = byId('panel')
  private telemetry = byId('telemetry')
  private metrics: HTMLElement[] = []
  private group = byId<HTMLSelectElement>('group')
  private config: Settings
  private edit: () => void
  private replay = false
  private last = 0
  panel = ''
  constructor(c: Settings, action: (name: string) => void, edit: () => void) {
    this.config = c
    this.edit = edit
    for (const element of document.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      element.onclick = () => { element.blur(); action(element.dataset.action!) }
    }
    const first = ['camera', 'cameraMotion', 'body', 'controls', 'haptics', 'view', 'weather', 'sound', 'ski', 'response', 'transfer', 'shear', 'butter', 'flight', 'rotation', 'impact']
    for (const key of [...first, ...Object.keys(ranges).filter(key => !first.includes(key))]) {
      this.group.add(new Option(human(key), key))
    }
    this.group.onchange = () => this.tune()
    byId('reset').onclick = () => this.tune(true)
    const dl = this.telemetry.querySelector('dl')!
    for (const label of ['Speed', 'Load', 'Edges L / R', 'Loads L / R', 'Slip', 'Snow', 'Sink', 'Grip loss', 'Flight', 'L (N·m·s)', 'Equivalent fall height', 'GPU', 'Canvas']) {
      const dt = document.createElement('dt'), dd = document.createElement('dd')
      dt.textContent = label
      dl.append(dt, dd); this.metrics.push(dd)
    }
    for (const [key, name] of Object.entries({ range: 'Groomed piste', rollers: 'Roller line', ice: 'Scoured ice', powder: 'Powder field', jump: '20 m table', cliff: 'Six metre drop' })) {
      const button = document.createElement('button')
      button.textContent = name
      button.onclick = () => action(`line:${key}`)
      byId('lines').append(button)
    }
  }
  playback(active: boolean) {
    if (this.replay === active) return
    this.replay = active
    this.sync()
  }
  sync() {
    if (this.panel === 'settings') this.tune()
  }
  private tune(reset = false) {
    const section = this.group.value as TuningGroup
    const fields = byId('values')
    fields.replaceChildren()
    const values: Record<string, number> = this.config[section]
    const locked = this.replay && !['camera', 'cameraMotion', 'view', 'weather', 'sound', 'controls', 'haptics'].includes(section)
    byId('readOnly').hidden = !locked
    byId<HTMLButtonElement>('reset').disabled = locked
    for (const [name, [initial, min, max, step]] of Object.entries(ranges[section])) {
      const bool = max === 1 && min === 0 && step === 1
      const row = document.createElement('label'), input = document.createElement('input'), display = document.createElement('output')
      if (reset) values[name] = initial
      row.textContent = descriptions[name] || human(name)
      input.type = bool ? 'checkbox' : 'range'
      input.disabled = locked
      input.min = String(min); input.max = String(max); input.step = String(step)
      input.value = display.value = String(values[name]); input.checked = !!values[name]
      input.oninput = () => {
        values[name] = bool ? +input.checked : input.valueAsNumber
        display.value = String(values[name])
        this.edit()
      }
      if (!bool) row.append(display)
      row.append(input); fields.append(row)
    }
    if (reset) this.edit()
  }
  start(waiting: boolean, paused: boolean) {
    byId('cue').hidden = (!waiting && !paused) || !!this.panel
    byId('go').querySelector('span')!.textContent = waiting ? 'Drop in' : 'Continue'
    document.body.classList.toggle('skiing', !waiting && !paused && !this.panel)
  }
  toggle(name: string) {
    if (name === 'debug') { this.telemetry.hidden = !this.telemetry.hidden; return }
    this.panel = this.panel === name ? '' : name
    this.dock.hidden = !this.panel
    for (const id of Object.keys(panelNames)) byId(id).hidden = id !== this.panel
    byId('title').textContent = panelNames[this.panel] || ''
    if (this.panel === 'settings') this.tune()
    if (this.panel) {
      if (document.pointerLockElement) document.exitPointerLock()
      this.dock.scrollTop = 0
      byId('close').focus()
    } else byId('slope').focus()
  }
  status(text: string) {
    const tag = byId('status')
    if (tag.textContent !== text) { tag.textContent = text; tag.hidden = !text }
  }
  update(s: State, now: number, timing: number, canvas: HTMLCanvasElement) {
    if (this.telemetry.hidden || now - this.last < 87) return
    this.last = now
    const n = (v: number) => v.toFixed(2)
    const fields = [`${n(s.speed)} m/s`, `${n(s.load)} g`, `${(s.leftEdge / DEG).toFixed(1)}° / ${(s.rightEdge / DEG).toFixed(1)}°`,
      `${n(s.leftLoad)} / ${n(s.rightLoad)} g`, `${n(s.slip)} m/s`, human(s.snow), `${Math.round(s.sink * 100)} cm`,
      `${(s.yield * 100).toFixed(0)}%`, `${n(s.air || s.lastAir)} s`, [s.momentum.x, s.momentum.y, s.momentum.z].map(x => x.toFixed(1)).join(' '),
      `${n(s.efh)} m`, timing ? `${n(timing)} ms` : 'No timer', `${canvas.width} × ${canvas.height}`]
    this.metrics.forEach((entry, i) => { entry.textContent = fields[i] })
  }
}
