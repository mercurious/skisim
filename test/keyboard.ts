import { DT, type Settings } from '../src/config.ts'
import { neutral, shape, type Intent } from '../src/control.ts'
import type { State } from '../src/sim.ts'

// Exact key-down and key-up clocks for two practice lines. Use the normal
// envelopes; no gamepad analog value or state adjustment is supplied here.
export function keys(id: string) {
  const k = neutral()
  return (s: State, c: Settings, out: Intent) => {
    const t = s.tick * DT
    if (id === 'keys-back') {
      k.pitch = k.fore = -(t >= 1.675 && t < 2.28 ? 1 : 0)
      k.flex = +(t > 2.34 && t < 3.68)
    } else {
      k.twist = t >= 1.446 && t < 2.17 ? (t < 1.686 ? -1 : 1) : 0
      k.fore = t > 1.85 && t < 2.03 ? -1 : 0
      k.flex = +(t > 2.24 && t < 3.93)
    }
    return shape(out, k, c.controls)
  }
}
