/**
 * Shorter or fuller walks, made by the curators of stops of the guided walk (Sutradhar, “Walk for children”, “Short walk”,
 * “Walk for scholars”), offered at the way in. The engine and all that follow it read TOUR_STOPS in place, so the chosen walk is put there.
 */
import { TOUR_STOPS, type TourStop } from '../config/tour'
import { setting } from '../sutradhar/settings'

export type Walk = 'children' | 'short' | 'scholars'
const NAMED: Record<Walk, () => readonly string[]> = {
  children: () => setting('walks', 'children'),
  short: () => setting('walks', 'short'),
  scholars: () => setting('walks', 'scholars'),
}
let whole: readonly TourStop[] | null = null
const stopsOf = (w: Walk) => NAMED[w]().flatMap((id) => (whole ?? TOUR_STOPS).find((s) => s.id === id.trim()) ?? [])

/** Those that are offered: two stops at least that the guided walk has. */
export const walksOffered = () => (Object.keys(NAMED) as Walk[]).filter((w) => stopsOf(w).length > 1)

/** The walk the guide follows from now on; without a name the whole one. */
export function chooseWalk(w?: Walk) {
  if (!w && !whole) return
  const next = w ? stopsOf(w) : whole!
  whole ??= TOUR_STOPS.slice()
  TOUR_STOPS.splice(0, TOUR_STOPS.length, ...next)
  if (!w) whole = null
}
