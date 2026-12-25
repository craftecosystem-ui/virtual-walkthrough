/** What curators decide about rooms: which are closed at present, and where one arrives. Their names are in i18n/content.ts. */
import type { Zone } from '../config/layout'
import { zoneAt } from '../config/layout'
import { MUSEUM } from '../config/museum'
import { resolveCircle } from '../navigation/collision'
import { setting } from './settings'

/** Closed now, at this hour and on this level of quality. */
export const isClosed = (room: string | null | undefined): boolean => !!room && setting('rooms', 'closed').includes(room)
export const closedAt = (x: number, z: number) => isClosed(zoneAt(x, z)?.id)

/** Where one arrives in a room. A place outside the room counts as not set; one in a wall or a table is moved out of it. */
export function arrival(z: Zone): Zone['spawn'] {
  const at = setting('rooms', 'arrive', { room: z.id })
  const turn = setting('rooms', 'turn', { room: z.id })
  const own = at.length === 3 && zoneAt(at[0], at[2])?.id === z.id ? resolveCircle(at[0], at[2], MUSEUM.visitor.collisionRadius + 0.02) : null
  if (!own && !turn) return z.spawn
  return { x: own?.x ?? z.spawn.x, z: own?.z ?? z.spawn.z, yawDeg: (z.spawn.yawDeg + turn + 360) % 360 }
}
