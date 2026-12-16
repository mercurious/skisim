// World: x across the hill to camera-right, y up, z down the fall line.
export const PI = Math.PI, TAU = 2 * PI, DEG = PI / 180
export const clamp = (x: number, lo = 0, hi = 1) => x < lo ? lo : x > hi ? hi : x
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const decay = (dt: number, tau: number) => 1 - Math.exp(-dt / tau)
export const approach = (a: number, b: number, dt: number, tau: number) => mix(a, b, decay(dt, tau))
export const wrap = (x: number) => x - TAU * Math.floor((x + PI) / TAU)
export function hash(i: number, j: number, seed: number) {
  let v = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1442695041)
  v = Math.imul(v ^ (v >>> 13), 1274126177)
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296
}
export function random(seed: number) {
  let n = seed | 0 || 1
  return () => {
    n ^= n << 13; n ^= n >>> 17; n ^= n << 5
    return (n >>> 0) / 4294967296
  }
}
export type Vec = { x: number, y: number, z: number }
export const v = (x = 0, y = 0, z = 0): Vec => ({ x, y, z })
export const UP = v(0, 1, 0), FORWARD = v(0, 0, 1), RIGHT = v(1)
export const add = (a: Vec, b: Vec) => v(a.x + b.x, a.y + b.y, a.z + b.z)
export const sub = (a: Vec, b: Vec) => v(a.x - b.x, a.y - b.y, a.z - b.z)
export const mul = (a: Vec, k: number) => v(a.x * k, a.y * k, a.z * k)
export const mad = (a: Vec, b: Vec, k: number) => v(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k)
export const blend = (a: Vec, b: Vec, t: number) => v(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t))
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
export const cross = (a: Vec, b: Vec) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
export const length = (a: Vec) => Math.sqrt(dot(a, a))
export const unit = (a: Vec, fallback = FORWARD) => {
  const d = length(a)
  return d > 1e-9 ? mul(a, 1 / d) : fallback
}
export const plane = (a: Vec, normal: Vec) => mad(a, normal, -dot(a, normal))
export const heading = (a: Vec) => Math.atan2(a.x, a.z)
export const direction = (yaw: number) => v(Math.sin(yaw), 0, Math.cos(yaw))
export const rotate = (a: Vec, axis: Vec, rad: number) => {
  const c = Math.cos(rad)
  return mad(mad(mul(a, c), cross(axis, a), Math.sin(rad)), axis, dot(axis, a) * (1 - c))
}
export type Basis = { r: Vec, u: Vec, f: Vec }
export const basis = (u: Vec, forward: Vec): Basis => {
  const r = unit(cross(u, forward), RIGHT)
  return { r, u, f: cross(r, u) }
}
export const local = (b: Basis, x: number, y: number, z: number) => mad(mad(mul(b.r, x), b.u, y), b.f, z)
export const along = (p: Vec, b: Basis, x: number, y: number, z: number) => add(p, local(b, x, y, z))
export function turn(b: Basis, axis: Vec, rad: number): Basis {
  return basis(unit(rotate(b.u, axis, rad)), rotate(b.f, axis, rad))
}

// Shortest rotation of an orthonormal frame. Limiting just the gaze vector
// leaves roll unbounded when an inverted skier looks through the horizon.
export function trackFrame(a: Basis, b: Basis, response: number, limit = PI) {
  if (response === 1 && limit >= PI) return b
  const skew = add(add(cross(a.r, b.r), cross(a.u, b.u)), cross(a.f, b.f))
  const sine = length(skew), cosine = dot(a.r, b.r) + dot(a.u, b.u) + dot(a.f, b.f) - 1
  const angle = Math.atan2(sine, cosine)
  if (angle < 1e-8) return b
  let axis: Vec
  if (sine > 1e-8) axis = mul(skew, 1 / sine)
  else {
    // At a half-turn A+B projects onto the one unchanged axis.
    const r = add(a.r, b.r), u = add(a.u, b.u), f = add(a.f, b.f)
    const larger = dot(r, r) > dot(u, u) ? r : u
    axis = unit(dot(larger, larger) > dot(f, f) ? larger : f)
  }
  return turn(a, axis, Math.min(limit, angle * response))
}
