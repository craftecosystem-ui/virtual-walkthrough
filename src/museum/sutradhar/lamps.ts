/**
 * The curators' share in a lamp: how strong, how warm, how wide. Asked for the works it lights, and else for the room its
 * light falls into, not the room the visitor is in: a room looked into from the next one keeps its own light.
 */
import * as THREE from 'three'
import { zoneAt } from '../config/layout'
import type { Vec3 } from '../config/museum'
import { soft } from './glide'
import type { At } from './reach'
import { setting, settingsTurn } from './settings'

export interface Work { type: string; id: string }
interface Lit { target: Vec3; works?: readonly Work[] }
interface Share { strength: number; warmth: number; width: number }
interface Kept extends Share { to: Share; turn: number }

const kept = new WeakMap<Lit, Kept>()
/** Warmth 0 is the lamp's own colour: whiter below, more golden above. */
export function warm(c: THREE.Color, warmth: number): THREE.Color {
  if (warmth > 0) c.multiply(tint.setRGB(1, 1 - 0.1 * warmth, 1 - 0.34 * warmth))
  else if (warmth < 0) c.multiply(tint.setRGB(1 + 0.14 * warmth, 1 + 0.05 * warmth, 1))
  return c
}
const tint = new THREE.Color()

function shareOf(l: Lit): Share {
  const room = zoneAt(l.target[0], l.target[2])?.id ?? null
  // a lamp over several works goes by the first that has a value of its own
  const of = (ask: (at: At) => number) => {
    const plain = ask({ room, work: null })
    return l.works?.map((work) => ask({ room, work })).find((v) => v !== plain) ?? plain
  }
  return {
    strength: of((at) => setting('light', 'lamps', at)),
    warmth: of((at) => setting('light', 'warmth', at)),
    width: of((at) => setting('light', 'width', at)),
  }
}
/** Once a frame for each lamp that burns. */
export function lampShare(l: Lit, dt: number): Readonly<Share> {
  let k = kept.get(l)
  if (!k) {
    const to = shareOf(l)
    kept.set(l, (k = { ...to, to, turn: settingsTurn() }))
    return k
  }
  if (k.turn !== settingsTurn()) {
    k.to = shareOf(l)
    k.turn = settingsTurn()
  }
  for (const f of ['strength', 'warmth', 'width'] as const) k[f] = soft(k[f], k.to[f], dt)
  return k
}
