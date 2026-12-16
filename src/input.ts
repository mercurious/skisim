import { DT, type Settings } from './config.ts'
import { analog, axes, neutral, shape, type Intent } from './control.ts'
import { approach, clamp } from './math.ts'
import type { State } from './sim.ts'

export const actions: Record<string, string> = {
  KeyC: 'camera', KeyR: 'drop', KeyP: 'pause', KeyT: 'debug', KeyH: 'help', Slash: 'help',
  Escape: 'close', KeyM: 'map', KeyL: 'replay', KeyB: 'pilot', KeyV: 'cinema', KeyF: 'fullscreen',
  KeyO: 'pointer', Enter: 'go', KeyG: 'settings', KeyK: 'save', KeyJ: 'open',
}
const riding: Record<string, true> = {
  KeyW: true, KeyA: true, KeyS: true, KeyD: true, ArrowLeft: true, ArrowRight: true, ArrowUp: true,
  ArrowDown: true, Space: true, KeyQ: true, KeyE: true, KeyZ: true, Backspace: true,
}
const padActions = ['go', 'camera', '', 'drop', '', '', '', '', 'map', 'pause', '', '', 'help', 'settings', 'replay', 'camera']
export function vibration(s: State, c: Settings) {
  const intensity = c.controls.vibration, h = c.haptics
  const rough = c[s.snow].rough * Math.min(1, s.speed / h.textureSpeed)
  return {
    strongMagnitude: clamp((h.compression * Math.max(0, s.load - h.compressionStart) + h.impact * s.thump) * intensity),
    weakMagnitude: s.mode === 'air' ? 0 : clamp((s.chatter * h.warning + rough * h.texture + Math.abs(s.slip) * h.scrub) * intensity),
  }
}
export class Input {
  private down = new Set<string>()
  private held = new Set<number>()
  private key = neutral()
  private raw = neutral()
  private output = neutral()
  private mx = 0
  private my = 0
  private drag = false
  private canvas: HTMLCanvasElement
  private action: (name: string) => void
  private buzz = 0
  private pad?: Gamepad
  rewind = false
  constructor(canvas: HTMLCanvasElement, action: (name: string) => void) {
    this.canvas = canvas
    this.action = action
    window.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
        if (event.code !== 'Escape') return
      }
      if (event.target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(event.code)) return
      const name = actions[event.code]
      if (!name && !riding[event.code]) return
      event.preventDefault()
      if (event.repeat) return
      if (name) action(name)
      else { this.down.add(event.code); action('go') }
    })
    window.addEventListener('keyup', e => this.down.delete(e.code))
    window.addEventListener('blur', () => this.clear())
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId)
      this.drag = true
      action('go')
    })
    canvas.addEventListener('pointermove', e => {
      if (!this.drag && document.pointerLockElement !== canvas) return
      this.mx += e.movementX
      this.my += e.movementY
    })
    canvas.addEventListener('lostpointercapture', () => { this.drag = false })
    canvas.addEventListener('contextmenu', e => e.preventDefault())
  }
  clear() {
    this.down.clear()
    this.mx = this.my = 0
    this.drag = false
    this.key = neutral()
    this.rewind = false
  }
  async lock() {
    if (document.pointerLockElement) document.exitPointerLock()
    else await this.canvas.requestPointerLock()
  }
  poll(c: Settings): Intent {
    const k = (key: string) => +this.down.has(key)
    const raw = this.raw
    raw.edge = k('KeyD') - k('KeyA')
    raw.fore = k('KeyW') - k('KeyS')
    raw.twist = k('ArrowRight') - k('ArrowLeft')
    raw.pitch = k('ArrowUp') - k('ArrowDown')
    raw.flex = k('Space')
    raw.left = k('KeyQ'); raw.right = k('KeyE')
    this.rewind = !!(k('KeyZ') || k('Backspace'))
    const out = this.output
    Object.assign(out, shape(this.key, raw, c.controls))
    const mouse = c.controls.mouseGain
    out.twist = clamp(out.twist + this.mx * mouse, -1, 1)
    out.pitch = clamp(out.pitch - this.my * mouse, -1, 1)
    this.mx = approach(this.mx, 0, DT, c.controls.mouseReturn); this.my = approach(this.my, 0, DT, c.controls.mouseReturn)
    const pads = navigator.getGamepads?.()
    const pad = this.pad = pads?.[0] ?? pads?.find(p => p?.connected) ?? undefined
    if (pad) {
      const val = (i: number) => pad.buttons[i]?.value ?? 0
      const axis = (i: number) => analog(pad.axes[i] || 0, c.controls)
      out.edge = clamp(out.edge + axis(0), -1, 1)
      out.fore = clamp(out.fore - axis(1), -1, 1)
      out.twist = clamp(out.twist + axis(2), -1, 1)
      out.pitch = clamp(out.pitch - axis(3), -1, 1)
      out.flex = Math.max(out.flex, val(7))
      out.left = Math.max(out.left, val(4)); out.right = Math.max(out.right, val(5))
      this.rewind ||= val(2) > .2 || val(6) > .2
      for (let i = 0; i < padActions.length; i++) {
        const name = padActions[i]
        if (!name) continue
        if (val(i) < .5) this.held.delete(i)
        else if (!this.held.has(i)) { this.held.add(i); this.action(name) }
      }
      for (const name of axes) if (Math.abs(out[name]) > .08) { this.action('active'); break }
    }
    return out
  }
  vibrate(s: State, c: Settings, now: number) {
    const motor = this.pad?.vibrationActuator
    if (!motor || now < this.buzz || !c.controls.vibration) return
    this.buzz = now + c.haptics.intervalMs
    const effect = vibration(s, c)
    if (effect.strongMagnitude + effect.weakMagnitude > .018) {
      void motor.playEffect('dual-rumble', { duration: c.haptics.pulseMs, ...effect }).catch(() => { this.buzz = Infinity })
    }
  }
}
