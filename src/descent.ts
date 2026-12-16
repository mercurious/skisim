import { type Intent } from './control.ts';
import { clamp, smooth, wrap } from './math.ts';
import { bottom, Mountain, parkX, zones } from './mountain.ts';
import { pilot } from './pilot.ts';
import type { Drop, State } from './sim.ts';
import type { LineSpec } from './lines.ts';

export function descent(m: Mountain, drop: Drop = { x: m.center(0), z: 0, speed: 1.25 }): LineSpec {
  const z = drop.z
  const zone = zones.findLast(zone => zone.z <= z) ?? zones[0]
  const park = z > 3570 && z < 4175 && Math.abs(drop.x - parkX) < 14
  const offset = drop.x - m.center(z)
  return {
    label: zone.name, terrain: m, drop,
    steer(s, c, out) {
      if (park && s.p.z < 4250) return parkGuide(s, out)
      const d = s.p.z
      const line = m.center(d + s.speed * .94) + offset * smooth(z + 270, z, d)
      const width = d > 4930 ? 2.4 : d > 1600 && d < 2660 ? 4.5 : 6
      const rollers = (d > 2660 && d < 2870) || (d > 3130 && d < 3340)
      pilot(s, c, { center: line, width, period: 5.5, targetSpeed: rollers ? 12.8 : 16 }, out)
      if (rollers) {
        const dist = d - (d < 3000 ? 2760 : 3230)
        out.flex = .52 * smooth(-48, -15, dist) * smooth(109, 93, dist)
      }
      if (s.mode === 'air') {
        out.pitch = out.flex = 0
        out.twist *= .25
      }
      if (s.speed < 5 && d < bottom - 12) out.fore = smooth(5, 1.2, s.speed)
      return out
    },
  }
}

// Align by heading and cross-track error, then stop fighting the edge at the lip.
function parkGuide(s: State, out: Intent) {
  const angle = Math.atan2(s.vel.x, Math.max(s.vel.z, 1))
  const error = Math.atan2(parkX - s.p.x, 14 + s.speed * .42)
  out.edge = s.mode === 'snow' ? clamp(wrap(error - angle) * 2.74, -.39, .39) : 0
  out.twist = out.pitch = out.fore = out.flex = out.left = out.right = 0
  return out
}
export function parkLine(m: Mountain) { return descent(m, { x: parkX, z: 3695, speed: 19.6 }) }

export function dropAt(m: Mountain, x: number, z: number): Drop {
  const table = m.takeoffs.find(f => f.type === 'table' && Math.abs(x - f.x) < 11 && z < f.z && z > f.z - 60)
  if (table) return { x, z, speed: table.speed + 3.65 }
  return { x, z, speed: z > 5500 ? 11 : 2.6 }
}
