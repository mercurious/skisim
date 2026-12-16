import { DT } from './config.ts'
import { DEG, dot, v } from './math.ts'
import type { Takeoff } from './shaping.ts'
import { sample, type Terrain } from './terrain.ts'
import { floorAt } from './works.ts'

export function audit(t: Terrain, lip: Takeoff, gravity = 9.81) {
  const { x, z, alongX, speed } = lip
  const h = floorAt(t, x, z, lip.deck ?? -1)
  const height = (d: number) => floorAt(t, x + (alongX ? d : 0), z + (alongX ? 0 : d), d <= 0 ? lip.deck ?? -1 : -1)
  // Incoming tangent, not a central difference across the unsupported lip.
  const angle = Math.atan((h - height(-.045)) / .045)
  const forward = speed * Math.cos(angle), up = speed * Math.sin(angle)
  const gap = (time: number) => h + time * (up - gravity * time * .5) - height(forward * time)
  let peak = 0, time = 0
  for (; time < 9; time += DT) {
    const delta = gap(time)
    if (delta <= 0 && peak > .003) break
    peak = Math.max(peak, delta)
  }
  if (time >= 9) throw new Error(`${lip.id}: no ballistic landing (peak clearance ${peak.toFixed(3)} m)`)
  let lo = time - DT, hi = time
  for (let i = 0; i < 20; i++) {
    const mid = .5 * (lo + hi)
    if (gap(mid) > 0) lo = mid
    else hi = mid
  }
  const d = hi * forward, lx = alongX ? x + d : x, lz = alongX ? z : z + d
  const hit = sample(t, lx, lz)
  const velocity = v(alongX ? forward : 0, up - gravity * hi, alongX ? 0 : forward)
  const normal = -dot(hit.n, velocity)
  return { ...lip, angle: angle / DEG, elevation: h, lx, lz, ly: hit.h, seconds: hi, clearance: peak, normal,
    efh: normal * normal / (2 * gravity), slope: Math.acos(hit.n.y) / DEG, material: hit.kind }
}
