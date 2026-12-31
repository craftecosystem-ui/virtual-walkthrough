/**
 * Room by room: on a slow line the door opens once the first room is whole, while the farther rooms' works still come. Nobody is let into the
 * sight of a room that is not whole: a jump waits where the visitor stands, a walk at the edge from which such a room could be seen, and one
 * line says what still comes (ui/StillComing.tsx). Who does not want to wait says so there, or at the door ("Enter without waiting").
 */
import { ZONES, ZONE_VISIBILITY, zoneAt, type ZoneId } from '../config/layout'
import { preparation } from '../effects/preparation'
import { visitor } from '../state/visitor'
import { missingIn, wanted } from '../utils/order'
import { store as files } from '../utils/store'
import { seenFrom } from './sight'

export interface Spot { x: number; z: number }

export const LOOK_MS = 200
/** So many looks after its last file a room is whole: what came is being set up. */
const CALM = 3
/** Who has walked this far from where they were held no longer waits there. */
const AWAY = 1.5

/** Rooms that lacked something, and for how many looks they have not lacked anything. */
const lack = new Map<ZoneId, number>()
/** Pieces that are here and are being made ready or fading in (effects/FadeIn.tsx). */
const pieces = new Map<object, ZoneId[]>()
let looked = -Infinity
let free = false

/** The jump or walk that is held: to where, on account of which room, and what is done when that room is whole. */
export const held: { room: ZoneId | null; to: Spot; at: Spot; go: (() => void) | null } = { room: null, to: { x: 0, z: 0 }, at: { x: 0, z: 0 }, go: null }

/** A piece has come to this place; the answer is called when it stands there to be seen. A work hangs on the wall, just outside the room. */
export function arriving(at: Spot): () => void {
  const it = {}
  const M = 0.6
  pieces.set(it, ZONES.filter(({ rect: r }) => at.x > r.minX - M && at.x < r.maxX + M && at.z > r.minZ - M && at.z < r.maxZ + M).map((z) => z.id))
  return () => void pieces.delete(it)
}

/** Works of this room that are not to be seen yet. */
export const comingTo = (room: ZoneId) => missingIn(room) + [...pieces.values()].filter((p) => p.includes(room)).length

/** The rooms in sight from there that are not whole. */
function lacking(p: Spot): ZoneId[] {
  if (!lack.size) return []
  const here = zoneAt(p.x, p.z)?.id
  const seen = seenFrom(p.x, p.z) ?? new Set(here ? ZONE_VISIBILITY[here] : [])
  // the room itself is named before those one sees from it
  return [...lack.keys()].filter((z) => seen.has(z)).sort((a, b) => Number(b === here) - Number(a === here))
}

/** The room that keeps the visitor from going there; what lacks already where they stand keeps nobody. */
export function holds(to: Spot): ZoneId | null {
  if (free || preparation.early) return null
  if (performance.now() - looked >= LOOK_MS) look()
  const there = lacking(to)
  if (!there.length) return null
  const here = new Set(lacking(visitor))
  return there.find((z) => !here.has(z)) ?? null
}

/** Goes there now, or as soon as what can be seen from there is whole. False: it waits. */
export function whenWhole(to: Spot, go: () => void): boolean {
  const room = holds(to)
  if (!room) {
    letGo()
    go()
    return true
  }
  visitor.walkTarget = null
  hold(room, to, go)
  return false
}

/** Held at the edge of what is whole, on foot. */
export function hold(room: ZoneId, to: Spot, go: (() => void) | null = null) {
  if (!go && held.go) return
  const same = held.room === room
  Object.assign(held, { room, to: { x: to.x, z: to.z }, at: { x: visitor.x, z: visitor.z }, go })
  // these files come next
  wanted.at = held.to
  if (!same) files.makeRoom()
}

export function letGo() {
  held.room = held.go = wanted.at = null
}

/** The visitor chose to go in now, and to see things come. */
export function goInNow() {
  free = true
  const { go } = held
  letGo()
  go?.()
}

/** Every LOOK_MS during the visit. */
export function look() {
  looked = performance.now()
  for (const { id } of ZONES) {
    if (comingTo(id)) lack.set(id, 0)
    else if (lack.has(id)) {
      const calm = lack.get(id)! + 1
      if (calm < CALM) lack.set(id, calm)
      else lack.delete(id)
    }
  }
  if (!held.room) return
  const room = holds(held.to)
  if (room) {
    held.room = room
    if (!held.go && Math.hypot(visitor.x - held.at.x, visitor.z - held.at.z) > AWAY) letGo()
    return
  }
  const { go } = held
  letGo()
  go?.()
}
