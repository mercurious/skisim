import workletURL from './audio.worklet.ts?worker&url'
import type { Cue } from './sound.ts'

export class Audio {
  private ctx?: AudioContext
  private node?: AudioWorkletNode
  private playing = false
  async unlock() {
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' })
      if (import.meta.env.DEV) {
        await ctx.audioWorklet.addModule('/src/audio.worklet.ts')
      } else {
        // Fetch the bundled module on the page's connection. A network-isolated
        // CDP target intercepts page fetches but not the worklet's own requests.
        const response = await fetch(workletURL)
        if (!response.ok) throw new Error(`Audio worklet: HTTP ${response.status}`)
        const url = URL.createObjectURL(await response.blob())
        try { await ctx.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
      }
      this.node = new AudioWorkletNode(ctx, 'snow-sound', { outputChannelCount: [2] })
      this.node.connect(ctx.destination)
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
  }
  update(c: Cue, playing: boolean) {
    if (!this.node || (!playing && !this.playing)) return
    this.playing = playing
    if (!playing) c.master = 0
    this.node.port.postMessage(c)
  }
}
