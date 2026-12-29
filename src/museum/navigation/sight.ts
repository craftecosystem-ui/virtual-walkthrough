/**
 * What can be seen from where. The table (sightTable.ts) holds, for every square metre of the floor, the rooms into which
 * a visitor there, or up to a metre further on, can look through open doorways: worked out from the walls themselves by
 * scripts/sight.ts, so that no doorway shows a room whose works are not drawn yet. tests/unit/sight.test.ts compares it
 * with the walls; after a change of the walls: npx tsx scripts/sight.ts
 */
import type { ZoneId } from '../config/layout'
import { CELLS, MIN_X, MIN_Z, ORDER, SETS } from './sightTable'

const rooms: (ReadonlySet<ZoneId> | undefined)[] = []

/** The rooms seen from about here; undefined where nobody can stand. */
export function seenFrom(x: number, z: number): ReadonlySet<ZoneId> | undefined {
  const row = CELLS[Math.floor(z - MIN_Z)], at = Math.floor(x - MIN_X)
  const n = row && at >= 0 ? parseInt(row.slice(at * 2, at * 2 + 2), 36) : NaN
  if (!n) return undefined
  return (rooms[n] ??= new Set(ORDER.filter((_, i) => SETS[n - 1] & (1 << i))))
}
