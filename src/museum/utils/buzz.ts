/**
 * A small tremor in the hand: a step chosen on the floor, a work opened, a block pressed on cloth.
 * Touch devices only, never with reduced motion. Browsers without vibration (iPhone) simply stay still.
 */
import { useMuseum } from '../state/store'
import { setting } from '../sutradhar/settings'

const TREMOR = { floor: 8, work: 12, stamp: 28 } as const

export function buzz(kind: keyof typeof TREMOR) {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return
  if (!setting('walking', 'buzz') || useMuseum.getState().reducedMotion || !window.matchMedia?.('(pointer: coarse)').matches) return
  try {
    navigator.vibrate(TREMOR[kind])
  } catch {
    /* not allowed here */
  }
}
