import { DT, type Settings } from '../config.ts'
import { DEG, UP, clamp, cross, dot, mad, mul, unit, v, type Vec } from '../math.ts'
import type { Camera, View } from '../camera.ts'
import { pose } from '../pose.ts'
import type { State } from '../sim.ts'
import type { Terrain } from '../terrain.ts'
import { type Gpu } from './device.ts'
import { Landscape, texture } from './landscape.ts'
import { Batch, Mesh, vertexLayout } from './mesh.ts'
import { drawRider } from './rider.ts'
import { Traces } from './traces.ts'
import { Imprint, imprintSpan } from './imprint.ts'
import { Forest, instanceLayout } from './forest.ts'
import { Town } from './town.ts'
import type { Snowfield } from '../snow.ts'
import worldShader from './world.wgsl?raw'
import postShader from './post.wgsl?raw'

const lightSize = 2048, halfShadow = 46
const depthFormat = 'depth32float', colorFormat = 'rgba8unorm'
function target(d: GPUDevice, format: GPUTextureFormat, w: number, h: number, sample = false) {
  return d.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | (sample ? GPUTextureUsage.TEXTURE_BINDING : 0) })
}
function sun(hour: number) {
  const angle = (hour - 12) * .154
  const elevation = .515 * Math.sin(Math.PI * (hour - 6) / 12)
  return unit(v(-Math.sin(angle), Math.tan(elevation), Math.cos(angle)))
}
function origin(p: Vec, x: Vec, y: Vec, l: Vec) {
  const scale = lightSize / (2 * halfShadow)
  const dx = Math.round(dot(p, x) * scale) / scale, dy = Math.round(dot(p, y) * scale) / scale
  return mad(mad(mul(x, dx), y, dy), l, dot(p, l))
}
export class Renderer {
  gpu: Gpu
  traces = new Traces()
  private landscape?: Landscape
  private town?: Town
  private current?: Terrain
  private imprint: Imprint
  private forest: Forest
  private foliage: GPURenderPipeline
  private branchShadow: GPURenderPipeline
  private uniform: GPUBuffer
  private values = new Float32Array(44)
  private frameGroup: GPUBindGroup
  private material: GPUBindGroup
  private shadow: GPURenderPipeline
  private scene: GPURenderPipeline
  private sky: GPURenderPipeline
  private post: GPURenderPipeline
  private plume: GPURenderPipeline
  private flakes: GPURenderPipeline
  private image?: GPUTexture
  private postGroup?: GPUBindGroup
  private depth?: GPUTexture
  private atlas: GPUTextureView
  private sampler: GPUSampler
  private rider = new Batch()
  private trail = new Batch()
  private spray = new Batch()
  private mesh = new Mesh(16384)
  private frame = 0
  get frames() { return this.frame }
  lastView?: View
  constructor(gpu: Gpu) {
    this.gpu = gpu
    const d = gpu.device
    this.uniform = d.createBuffer({ size: this.values.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    const program = d.createShaderModule({ label: 'Alpine materials', code: worldShader })
    const grade = d.createShaderModule({ label: 'Lens', code: postShader })
    const both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT
    const common = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: both, buffer: {} },
      { binding: 1, visibility: both, texture: {} },
      { binding: 2, visibility: both, sampler: {} },
    ] })
    const maps = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
    ] })
    const layout = d.createPipelineLayout({ bindGroupLayouts: [common, maps] })
    const depthStencil: GPUDepthStencilState = { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }
    const vertex = { module: program, entryPoint: 'project', buffers: [vertexLayout] }
    const lightLayout = d.createPipelineLayout({ bindGroupLayouts: [common] })
    const shadowDepth: GPUDepthStencilState = { ...depthStencil, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.15 }
    this.shadow = d.createRenderPipeline({ label: 'Sun depth', layout: lightLayout,
      vertex: { module: program, entryPoint: 'shadow', buffers: [vertexLayout] }, depthStencil: shadowDepth })
    const buffers = [vertexLayout, instanceLayout]
    this.forest = new Forest(d)
    this.branchShadow = d.createRenderPipeline({ label: 'Forest shadows', layout: lightLayout,
      vertex: { module: program, entryPoint: 'shadowForest', buffers }, depthStencil: shadowDepth })
    this.foliage = d.createRenderPipeline({ label: 'Forest', layout, depthStencil,
      vertex: { module: program, entryPoint: 'forest', buffers },
      fragment: { module: program, entryPoint: 'scene', targets: [{ format: colorFormat }] } })
    this.scene = d.createRenderPipeline({ label: 'Snow and rider', layout, vertex, depthStencil,
      fragment: { module: program, entryPoint: 'scene', targets: [{ format: colorFormat }] } })
    this.sky = d.createRenderPipeline({ label: 'Sky', layout, vertex: { module: program, entryPoint: 'full' },
      depthStencil: { ...depthStencil, depthCompare: 'greater-equal', depthWriteEnabled: false },
      fragment: { module: program, entryPoint: 'sky', targets: [{ format: colorFormat }] } })
    const cloud = { layout, depthStencil: { ...depthStencil, depthWriteEnabled: false },
      fragment: { module: program, entryPoint: 'particles', targets: [{ format: colorFormat, blend: {
        color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' },
      } }] } } satisfies Omit<GPURenderPipelineDescriptor, 'vertex'>
    this.plume = d.createRenderPipeline({ label: 'Suspended crystals', vertex, ...cloud })
    this.flakes = d.createRenderPipeline({ label: 'Spindrift', vertex: { module: program, entryPoint: 'flurry' }, ...cloud })
    this.post = d.createRenderPipeline({ label: 'Lens response', layout: 'auto', vertex: { module: grade, entryPoint: 'full' },
      fragment: { module: grade, entryPoint: 'grade', targets: [{ format: gpu.format }] } })
    this.sampler = d.createSampler({ minFilter: 'linear', magFilter: 'linear' })
    this.atlas = target(d, depthFormat, lightSize, lightSize, true).createView()
    this.imprint = new Imprint(d)
    this.frameGroup = d.createBindGroup({ layout: common, entries: [
      { binding: 0, resource: { buffer: this.uniform } },
      { binding: 1, resource: this.imprint.texture.createView() },
      { binding: 2, resource: d.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', minFilter: 'linear', magFilter: 'linear' }) },
    ] })
    this.material = d.createBindGroup({ layout: maps, entries: [
      { binding: 0, resource: texture(d).createView() },
      { binding: 1, resource: d.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' }) },
      { binding: 2, resource: this.atlas },
      { binding: 3, resource: d.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' }) },
    ] })
  }
  // Some headless compositors return a magenta sentinel for canvas.toDataURL().
  // Copy the presented texture in the same task, before the swapchain advances.
  private async pixels<T>(read: (data: Uint8Array<ArrayBuffer>, width: number, height: number, stride: number) => T) {
    const { device, context } = this.gpu
    const texture = context.getCurrentTexture()
    const { width, height } = texture
    const bytesPerRow = Math.ceil(width / 64) * 256
    const dst = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
    const encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture }, { buffer: dst, bytesPerRow }, [width, height])
    device.queue.submit([encoder.finish()])
    await dst.mapAsync(GPUMapMode.READ)
    try { return read(new Uint8Array(dst.getMappedRange()), width, height, bytesPerRow) }
    finally { dst.unmap(); dst.destroy() }
  }
  videoFrame(timestamp: number) {
    return this.pixels((data, codedWidth, codedHeight, stride) => new VideoFrame(data, {
      codedWidth, codedHeight, timestamp, layout: [{ offset: 0, stride }],
      format: this.gpu.format === 'bgra8unorm' ? 'BGRA' : 'RGBA',
    }))
  }
  readback(type = 'image/png', quality = .93) {
    return this.pixels((raw, width, height, stride) => {
      const pixels = new ImageData(width, height)
      for (let row = 0; row < height; row++) {
        pixels.data.set(raw.subarray(row * stride, row * stride + width * 4), row * width * 4)
      }
      if (this.gpu.format === 'bgra8unorm') {
        const data = pixels.data
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i + 2]; data[i + 2] = data[i]; data[i] = r
        }
      }
      const flat = document.createElement('canvas')
      flat.width = width; flat.height = height
      flat.getContext('2d', { willReadFrequently: true })!.putImageData(pixels, 0, 0)
      return flat.toDataURL(type, quality)
    })
  }
  private resize(w: number, h: number) {
    if (this.image?.width === w && this.image.height === h) return
    const d = this.gpu.device
    this.depth?.destroy(); this.image?.destroy()
    this.depth = target(d, depthFormat, w, h)
    this.image = target(d, colorFormat, w, h, true)
    this.postGroup = d.createBindGroup({ layout: this.post.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: this.uniform } }, { binding: 1, resource: this.image.createView() }, { binding: 2, resource: this.sampler },
    ] })
  }
  draw(s: State, c: Settings, world: Terrain, snow: Snowfield, camera: Camera, w: number, h: number) {
    const { device: d, context, timer } = this.gpu
    this.resize(w, h)
    if (world !== this.current) {
      this.landscape?.destroy()
      this.landscape = new Landscape(d, world)
      this.town?.destroy()
      this.town = new Town(d, world)
      this.current = world
    }
    const land = this.landscape!
    land.center(s.p, s.vel)
    this.imprint.update(snow, s.p)
    const body = pose(s, c, world)
    const view = this.lastView = camera.view(s, c, world, body.head, w / h)
    this.forest.prepare(world, s.p, view, w / h)
    const mesh = this.mesh
    mesh.clear()
    const visibleRider = drawRider(mesh, body, s, c, world, camera.lens === 'pov')
    this.rider.upload(d, mesh, true)
    mesh.clear()
    this.traces.tracks(mesh, s)
    this.trail.upload(d, mesh, true)
    mesh.clear()
    this.traces.spray(mesh, s, view, c.body.gravity)
    this.spray.upload(d, mesh, true)
    const l = sun(c.view.hour), x = unit(cross(UP, l)), y = cross(l, x)
    const lightCenter = origin(s.p, x, y, l)
    const data = this.values
    const vec = (i: number, p: Vec, a: number) => { data[i] = p.x; data[i + 1] = p.y; data[i + 2] = p.z; data[i + 3] = a }
    vec(0, view.eye, w / h); vec(4, view.r, Math.tan(view.fov * .5 * DEG))
    vec(8, view.u, s.tick * DT); vec(12, view.f, view.blur)
    vec(16, l, clamp(1.45 - 1.7 * l.y)); vec(20, lightCenter, c.view.haze)
    vec(24, x, halfShadow); vec(28, y, c.view.shadows)
    data.set([c.view.glitter, c.view.detail, 1 / w, 1 / h, s.p.x, s.ground, s.p.z, s.mode === 'air' ? 0 : 1], 32)
    data.set([c.weather.overcast, c.weather.snowfall, c.weather.drift, imprintSpan], 40)
    d.queue.writeBuffer(this.uniform, 0, data)
    const encoder = d.createCommandEncoder()
    if (c.view.shadows) {
      const pass = encoder.beginRenderPass({ label: 'Shadows', colorAttachments: [], timestampWrites: timer.stamp(true),
        depthStencilAttachment: { view: this.atlas, depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'store' } })
      pass.setPipeline(this.shadow); pass.setBindGroup(0, this.frameGroup)
      land.draw(pass, view, w / h, true); this.rider.draw(pass)
      this.town!.draw(pass, s.p.z, true)
      pass.setPipeline(this.branchShadow); this.forest.draw(pass, true); pass.end()
    }
    const main = encoder.beginRenderPass({ label: 'Scene', timestampWrites: c.view.shadows ? undefined : timer.stamp(true),
      colorAttachments: [{ view: this.image!.createView(), loadOp: 'clear', storeOp: 'store' }],
      depthStencilAttachment: { view: this.depth!.createView(), depthLoadOp: 'clear', depthClearValue: 0, depthStoreOp: 'discard' } })
    main.setPipeline(this.scene); main.setBindGroup(0, this.frameGroup); main.setBindGroup(1, this.material)
    this.rider.draw(main, 1, 0, visibleRider); this.trail.draw(main)
    this.town!.draw(main, s.p.z, false)
    land.draw(main, view, w / h, false)
    main.setPipeline(this.foliage); this.forest.draw(main, false)
    main.setPipeline(this.sky); main.draw(3)
    main.setPipeline(this.plume); this.spray.draw(main)
    const flakes = Math.floor(c.weather.snowfall * 8270 + (s.snow === 'powder' ? 380 : 176))
    main.setPipeline(this.flakes); main.draw(6, flakes)
    main.end()
    const post = encoder.beginRenderPass({ label: 'Post', timestampWrites: timer.stamp(false),
      colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] })
    post.setPipeline(this.post); post.setBindGroup(0, this.postGroup!); post.draw(3); post.end()
    timer.submit(encoder, this.frame++)
  }
}
