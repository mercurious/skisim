import { DT, type Settings } from './config.ts'
import { clamp } from './math.ts'

export interface Intent {
  edge: number
  fore: number
  twist: number
  pitch: number
  flex: number
  left: number
  right: number
}
export const neutral = (): Intent => ({ edge: 0, fore: 0, twist: 0, pitch: 0, flex: 0, left: 0, right: 0 })
export const axes = Object.keys(neutral()) as (keyof Intent)[]
export function glide(value: number, target: number, attack: number, release: number) {
  const undo = (target - value) * value < 0
  const inc = DT / (undo ? release : attack)
  return value + clamp(target - value, -inc, inc)
}
export function shape(out: Intent, keys: Intent, c: Settings['controls']) {
  for (const k of axes) {
    out[k] = k === 'flex' ? glide(out[k], keys[k], c.legAttack, c.legRelease) : glide(out[k], keys[k], c.attack, c.release)
  }
  return out
}
export function analog(raw: number, { deadzone, stickCurve }: Settings['controls']) {
  const a = clamp((Math.abs(raw) - deadzone) / (1 - deadzone))
  return Math.sign(raw) * a * (1 - stickCurve + stickCurve * a)
}
