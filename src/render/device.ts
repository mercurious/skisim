export interface Gpu {
  device: GPUDevice
  context: GPUCanvasContext
  format: GPUTextureFormat
  info: GPUAdapterInfo
  timer: Timer
}
export async function connect(canvas: HTMLCanvasElement, failure: (message: string) => void): Promise<Gpu> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('No WebGPU adapter. Use npm run play on Asahi, or open localhost in Chrome with Vulkan and WebGPU enabled. Check chrome://gpu for driver errors.')
  const requiredFeatures: GPUFeatureName[] = adapter.features.has('timestamp-query') ? ['timestamp-query'] : []
  const device = await adapter.requestDevice({ requiredFeatures })
  device.lost.then(info => { if (info.reason !== 'destroyed') failure(`GPU device lost. Reload to reconnect. ${info.message}`) })
  device.addEventListener('uncapturederror', e => failure(e.error.message))
  const format = navigator.gpu.getPreferredCanvasFormat()
  const context = canvas.getContext('webgpu')
  if (!context) throw new Error('Chrome could not create a WebGPU canvas. Restart with npm run play.')
  context.configure({ device, format, alphaMode: 'opaque',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC })
  return { device, context, format, info: adapter.info, timer: new Timer(device) }
}

// A non-blocking ring. Never map an in-flight buffer or wait for a query on the play path.
export class Timer {
  private queries?: GPUQuerySet
  private resolve?: GPUBuffer
  private pool: GPUBuffer[] = []
  private device: GPUDevice
  private pending = new Set<Promise<void>>()
  last = 0
  average = 0
  onSample?: (ms: number, frame: number) => void
  constructor(device: GPUDevice) {
    this.device = device
    if (!device.features.has('timestamp-query')) return
    this.queries = device.createQuerySet({ type: 'timestamp', count: 2 })
    this.resolve = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC })
    for (let i = 0; i < 8; i++) this.pool.push(device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }))
  }
  get supported() { return !!this.queries }
  stamp(first: boolean): GPURenderPassTimestampWrites | undefined {
    if (!this.queries || !this.pool.length) return
    return first ? { querySet: this.queries, beginningOfPassWriteIndex: 0 } : { querySet: this.queries, endOfPassWriteIndex: 1 }
  }
  submit(encoder: GPUCommandEncoder, frame: number) {
    const read = this.pool.pop()
    if (this.queries && this.resolve && read) {
      encoder.resolveQuerySet(this.queries, 0, 2, this.resolve, 0)
      encoder.copyBufferToBuffer(this.resolve, 0, read, 0, 16)
    }
    this.device.queue.submit([encoder.finish()])
    if (!read) return
    const done = read.mapAsync(GPUMapMode.READ).then(() => {
      const stamp = new BigInt64Array(read.getMappedRange())
      const time = Number(stamp[1] - stamp[0]) / 1e6
      read.unmap()
      this.pool.push(read)
      if (time >= 0) {
        this.last = time
        this.average = this.average ? .95 * this.average + .05 * time : time
        this.onSample?.(time, frame)
      }
    }).finally(() => this.pending.delete(done))
    this.pending.add(done)
  }
  async flush() {
    await this.device.queue.onSubmittedWorkDone()
    await Promise.all(this.pending)
  }
}
