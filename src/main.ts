import { Audio } from './audio.ts'
import { Camera, type Lens } from './camera.ts'
import { defaults, HZ } from './config.ts'
import { neutral, type Intent } from './control.ts'
import { Input } from './input.ts'
import { line } from './lines.ts'
import { TrailMap } from './map.ts'
import { clamp } from './math.ts'
import { nearby } from './props.ts'
import { connect } from './render/device.ts'
import { Renderer } from './render/renderer.ts'
import { Clock, Session } from './session.ts'
import { cue } from './sound.ts'
import { UI, byId } from './ui.ts'
import { pack, unpack } from './recording.ts'

const canvas = byId<HTMLCanvasElement>('slope')
const notice = byId('notice')
const query = new URLSearchParams(location.search)
const manual = query.has('step')
let failed = false
function failure(message: string) {
  if (failed) return
  failed = true
  console.error(message)
  notice.textContent = message
  notice.classList.add('error'); notice.hidden = false
}
async function main() {
  const gpu = await connect(canvas, failure)
  const renderer = new Renderer(gpu)
  const camera = new Camera(), clock = new Clock(), audio = new Audio()
  const cameraHistory: object[] = []
  const c = defaults(), automatic = neutral()
  let name = query.get('line') || 'mountain', seed = Number(query.get('seed')) || 1949
  let route = line(name, seed), run = new Session(route.terrain, route.drop, c)
  let waiting = true, paused = false, pilot = manual, rewinding = false
  let dirty = true, then = 0, scale = 1, paced = 0, muted = false
  const ui = new UI(c, action, () => {
    if (!run.replaying) run.edit()
    if (run.state.tick === 0) camera.reset()
    dirty = true
  })
  const input = new Input(canvas, action)
  const map = new TrailMap(seed, spec => {
    route = spec; name = 'mountain'; seed = spec.terrain.seed
    ui.toggle(''); reset(); ui.start(true, false)
    const url = new URL(location.href)
    url.searchParams.delete('line'); url.searchParams.set('seed', String(seed))
    history.replaceState(null, '', url)
  })
  function unlock() {
    if (manual || muted) return
    void audio.unlock().catch(error => {
      muted = true; console.error(error); ui.status('Sound unavailable · reload to retry')
    })
  }
  function reset() {
    run = new Session(route.terrain, route.drop, c)
    run.onRestore = () => ui.sync()
    ui.playback(false)
    renderer.traces.reset(); clock.reset(); camera.reset(); cameraHistory.length = 0
    Object.assign(automatic, neutral()); input.clear()
    dirty = true; waiting = !manual; paused = rewinding = false
  }
  const file = byId<HTMLInputElement>('openReplay')
  const reply = byId('fileStatus')
  async function load(blob: Blob, lens: Lens = camera.lens) {
    const saved = await unpack(blob)
    name = saved.course; seed = saved.run.seed
    route = { ...line(name, seed), drop: saved.run.drop }
    reset()
    run.run = saved.run
    camera.lens = lens
    playTape()
  }
  function playTape() {
    run.replay()
    input.clear(); renderer.traces.reset(); clock.reset(); camera.reset(); cameraHistory.length = 0
    rewinding = pilot = waiting = paused = false
    camera.step(run.state, c, route.terrain)
    ui.toggle(''); ui.playback(true); ui.start(false, false)
    then = 0; dirty = true
  }
  function takeOver() {
    run.edit()
    ui.playback(false)
    pilot = false
  }
  async function download() {
    if (!run.run.tape.length) {
      reply.textContent = 'Drop in first. The recording starts on your first input.'
      return
    }
    const url = URL.createObjectURL(await pack(name, run.run))
    const link = document.createElement('a')
    link.download = `fall-line-${seed}-${run.state.tick}.ski`; link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    reply.textContent = 'Recording saved. Open the .ski file here to replay.'
  }
  file.onchange = async () => {
    const selection = file.files?.[0]
    if (!selection) return
    unlock()
    try { await load(selection); reply.textContent = '' }
    catch {
      if (ui.panel !== 'help') ui.toggle('help')
      ui.start(waiting, paused)
      reply.textContent = 'Cannot open this recording. Choose a .ski file from this version of Fall Line.'
    } finally { file.value = '' }
  }
  function action(key: string) {
    if (key === 'active' && (!waiting || ui.panel)) return
    if (key === 'save') { void download(); return }
    if (key === 'open') { file.click(); return }
    if (key === 'go' || key === 'active') {
      if (ui.panel && ui.panel !== 'settings') return
      unlock(); waiting = paused = false
    } else if (key === 'camera') camera.lens = camera.lens === 'follow' ? 'pov' : 'follow'
    else if (key === 'cinema') camera.lens = camera.lens === 'cinema' ? 'overhead' : camera.lens === 'overhead' ? 'follow' : 'cinema'
    else if (key === 'drop' || key.startsWith('line:')) {
      if (key.startsWith('line:')) { name = key.slice(5); route = line(name, seed) }
      ui.toggle(''); reset(); unlock()
      if (key === 'drop') waiting = false
    } else if (key === 'replay' && run.run.tape.length) {
      playTape(); unlock()
    } else if (key === 'pilot') {
      if (run.replaying) takeOver()
      pilot = !pilot
      waiting = paused = false; ui.toggle(''); unlock()
    } else if (key === 'pause') {
      if (waiting) { waiting = false; unlock() }
      else paused = !paused
    } else if (key === 'close') {
      if (ui.panel) ui.toggle('')
      else if (!waiting) paused = !paused
    } else if (key === 'pointer') void input.lock()
    else if (key === 'fullscreen') {
      if (document.fullscreenElement) void document.exitFullscreen()
      else void document.documentElement.requestFullscreen()
    } else if (['debug', 'help', 'settings', 'map'].includes(key)) {
      ui.toggle(key)
      if (key === 'map' && ui.panel === 'map') map.show(run.state, route)
    }
    if (run.ended && !paused && !waiting) takeOver()
    dirty = true
    ui.start(waiting, paused)
  }
  function step(u: Intent, rewind: boolean) {
    if (rewinding && !rewind && run.replaying) takeOver()
    if (pilot && !run.replaying && !rewind) u = route.steer(run.state, c, automatic)
    if (!manual && !rewind) cameraHistory[run.state.tick % run.historyTicks] = camera.snapshot()
    const s = run.advance(u, rewind)
    renderer.traces.step(s, c, route.terrain)
    if (rewind) Object.assign(camera, cameraHistory[s.tick % run.historyTicks])
    else camera.step(s, c, route.terrain)
    rewinding = rewind
  }
  function render(width?: number, height?: number) {
    const dpr = window.devicePixelRatio || 1
    const factor = c.view.scale * (c.view.autoScale ? scale : 1)
    const w = width || Math.max(2, Math.round(innerWidth * dpr * factor)), h = height || Math.max(2, Math.round(innerHeight * dpr * factor))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    renderer.draw(run.state, c, route.terrain, run.sim.snow, camera, w, h)
    dirty = false
  }
  function playing() { return !waiting && !paused && !document.hidden && (!ui.panel || ui.panel === 'settings') }
  function frame(now: number) {
    if (failed) return
    const elapsed = then ? clamp((now - then) / 1000, 0, .085) : 0
    then = now
    if (playing()) {
      clock.advance(elapsed, () => {
        const u = input.poll(c)
        if (playing()) step(u, input.rewind)
      })
      if (run.ended) { paused = true; ui.start(false, true) }
      input.vibrate(run.state, c, now)
      dirty = true
      if (gpu.timer.average && c.view.autoScale && ++paced >= 50) {
        paced = 0
        const ms = gpu.timer.average
        if (ms > 14.5) scale = Math.max(.36, scale - .075)
        else if (ms < 9) scale = Math.min(1, scale + .035)
      }
    } else input.poll(c)
    if (dirty) render()
    const { near, side } = nearby(route.terrain, run.state)
    audio.update(cue(run.state, c, near, side, renderer.lastView), playing() && !rewinding)
    ui.update(run.state, now, gpu.timer.average, canvas)
    if (!muted) ui.status(rewinding && playing() ? 'Rewinding' : run.ended ? 'Replay complete' : run.replaying ? 'Replay' : pilot ? 'Pilot' : '')
    requestAnimationFrame(frame)
  }
  window.addEventListener('resize', () => { dirty = true })
  window.addEventListener('blur', () => { if (!waiting && !paused && !manual) action('pause') })
  document.addEventListener('visibilitychange', () => { then = 0; if (document.hidden) audio.update(cue(run.state, c), false) })
  camera.lens = query.get('view') === 'pov' ? 'pov' : 'follow'
  reset()
  render()
  await gpu.timer.flush()
  if (failed) return
  notice.hidden = true
  ui.start(waiting, paused)
  if (manual) {
    const samples: number[] = []
    const instrument = {
      load,
      info: { vendor: gpu.info.vendor, architecture: gpu.info.architecture, timer: gpu.timer.supported, hz: HZ },
      reset(course: string, lens: Lens, newSeed = 1949) {
        seed = newSeed
        if (course !== name || newSeed !== route.terrain.seed) { name = course; route = line(name, seed) }
        camera.lens = lens; reset()
      },
      step(ticks: number) { for (let i = 0; i < ticks; i++) step(automatic, false) },
      draw(width: number, height: number, lens?: Lens) {
        if (lens) camera.lens = lens
        render(width, height)
      },
      readback: (type?: string, quality?: number) => renderer.readback(type, quality),
      frame: (timestamp: number) => renderer.videoFrame(timestamp),
      sample() {
        const s = run.state, { near, side } = nearby(route.terrain, s)
        return { s, view: renderer.lastView, cue: cue(s, c, near, side, renderer.lastView) }
      },
      telemetry(frame: number) {
        const { s, view, cue } = this.sample()
        return { frame, cue, p: s.p, velocity: s.vel, g: s.load, n: s.normal, height: s.height, sink: s.sink,
          mode: s.mode, surface: s.snow, edge: s.edge, attack: s.attack, lean: s.lean, loss: s.yield,
          launch: s.momentum, omega: s.omega, contact: s.platform, grab: Math.max(s.grabL, s.grabR),
          air: s.air, efh: s.efh, error: s.error, switch: s.switch, outcome: s.landing, view }
      },
      record() {
        samples.length = 0
        const start = renderer.frames
        gpu.timer.onSample = (ms, frame) => { samples[frame - start] = ms }
      },
      samples, flush: () => gpu.timer.flush(), config: c,
    }
    Object.assign(window, { instrument })
  } else requestAnimationFrame(frame)
}
void main().catch(error => failure(error instanceof Error ? error.message : String(error)))
