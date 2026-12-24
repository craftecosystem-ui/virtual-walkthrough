/**
 * Values this museum reads from Sutradhar (`sd_values`): what it declares here, and nothing else. A record that is missing,
 * of a wrong kind or out of range changes nothing. The server sends them only when SUTRADHAR_VALUES=1 (server/sutradhar.ts).
 */
import { MUSEUM } from '../config/museum'

/** Record → field → the least and the most. `walking`: metres a second, and the height of the eyes in metres. */
export const DECLARED: Record<string, Record<string, readonly [number, number]>> = { walking: { speed: [0.6, 2.5], run: [1, 5], eye: [1.1, 1.9] } }
export type Values = Record<string, Record<string, number>>

export function cleanValues(raw: Record<string, unknown>): Values | undefined {
  const out: Values = {}
  for (const [key, fields] of Object.entries(DECLARED)) {
    const r = raw[key]
    if (!r || typeof r !== 'object') continue
    for (const [f, [least, most]] of Object.entries(fields)) {
      const v = (r as Record<string, unknown>)[f]
      if (typeof v === 'number' && v >= least && v <= most) (out[key] ??= {})[f] = v
    }
  }
  return Object.keys(out).length ? out : undefined
}
/** Before the scene is imported (content.ts), so whatever copies one of these numbers copies the new one. */
export function applyValues(values: unknown) {
  if (!values || typeof values !== 'object') return
  const w = cleanValues(values as Record<string, unknown>)?.walking
  if (!w) return
  const v = MUSEUM.visitor as { walkSpeed: number; briskSpeed: number; eyeHeight: number }
  if (w.speed) v.walkSpeed = w.speed
  if (w.run) v.briskSpeed = Math.max(w.run, v.walkSpeed)
  if (w.eye) v.eyeHeight = w.eye
}
