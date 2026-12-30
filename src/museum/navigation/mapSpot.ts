/**
 * A click on the map: where in the drawing it fell, and where one comes to stand for it. On that very spot if one
 * can stand there; otherwise (a wall, a table, a plinth) as near to it as the room allows. Pure maths apart from
 * `pointOn`; tests/unit/map-spot.test.ts asks it for every room.
 */
import { MUSEUM } from '../config/museum'
import { zoneAt, type Zone } from '../config/layout'
import { arrival, isClosed } from '../sutradhar/rooms'
import { resolveCircle, segmentBlocked } from './collision'
import { wayTo } from './way'

/** Null for a click made with a key or by a reader of the page: that means the room, and no spot in it. */
export function pointOn(svg: SVGSVGElement | null, e: { clientX: number; clientY: number; detail: number }): { x: number; z: number } | null {
  if (!svg || !e.detail) return null
  // older browsers give the box of a thing that is zoomed in its own units, not in the window's
  let zoom = 1
  if ((svg as { currentCSSZoom?: number }).currentCSSZoom === undefined) for (let n: Element | null = svg; n; n = n.parentElement) zoom *= Number.parseFloat(getComputedStyle(n).getPropertyValue('zoom')) || 1
  const b = svg.getBoundingClientRect()
  const v = svg.viewBox.baseVal
  const k = Math.min(b.width / v.width, b.height / v.height) * zoom
  if (!(k > 0)) return null
  // the drawing lies in the middle of its box
  return { x: v.x + v.width / 2 + (e.clientX - (b.left + b.width / 2) * zoom) / k, z: v.y + v.height / 2 + (e.clientY - (b.top + b.height / 2) * zoom) / k }
}

const R = MUSEUM.visitor.collisionRadius + 0.005 // more, and nobody would stand between two rows of seats

/** Where one arrives in a room, clear of whatever stands there: set down against a table one would be pushed off it, and slide on. */
export function arriveIn(room: Zone) {
  const a = arrival(room)
  return { ...a, ...resolveCircle(a.x, a.z, MUSEUM.visitor.collisionRadius + 0.02) }
}

const FAR = 10
const STEP = 0.3

/** Null when nobody can stand anywhere near: then one goes to where one arrives in the room. */
export function spotIn(room: Zone, x: number, z: number): { x: number; z: number } | null {
  // where one arrives may touch a table: one is pushed clear of it with the first step
  const door = arrival(room)
  const from = resolveCircle(door.x, door.z, R)
  const reached = (p: { x: number; z: number }) => wayTo(from, p) !== null
  /** In a narrow corner one is pushed from wall to wall, and comes to rest nowhere. */
  const rests = (p: { x: number; z: number }) => {
    const q = resolveCircle(p.x, p.z, R)
    return Math.hypot(q.x - p.x, q.z - p.z) < 1e-3
  }
  const at = resolveCircle(x, z, R)
  const own = zoneAt(at.x, at.z)
  // a hand's breadth from a wall is still the spot that was clicked
  if (own && !isClosed(own.id) && Math.hypot(at.x - x, at.z - z) <= R && rests(at) && reached(at)) return at
  const shut: { x: number; z: number }[] = []
  let best: { x: number; z: number } | null = null
  let least = Infinity
  // whoever is pushed clear of a thing may come to rest nearer than any spot that was free by itself; a ring beyond that has nothing nearer
  for (let r = 0; r <= FAR && r - R < least; r += STEP) {
    const n = Math.max(1, Math.ceil((2 * Math.PI * r) / STEP))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI
      const p = { x: x + Math.sin(a) * r, z: z - Math.cos(a) * r }
      const q = resolveCircle(p.x, p.z, R)
      const far = Math.hypot(q.x - x, q.z - z)
      if (far >= least || zoneAt(q.x, q.z)?.id !== room.id || !rests(q)) continue
      // what lies open to a spot nobody gets to is not got to either
      if (shut.some((o) => !segmentBlocked(o.x, o.z, q.x, q.z))) continue
      if (reached(q)) {
        best = q
        least = far
      } else if (Math.hypot(q.x - p.x, q.z - p.z) < 1e-6 && shut.push(q) > 40) return best // a spot right at a wall says nothing of the room around it
    }
  }
  return best
}

const TURNS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]

/** Which way one looks there, as a compass gives it: as before, unless that would be straight at a wall. */
export function lookFrom(at: { x: number; z: number }, yaw: number): number {
  const compass = (-yaw * 180) / Math.PI
  const open = TURNS.find((t) => {
    const a = ((compass + t) * Math.PI) / 180
    return !segmentBlocked(at.x, at.z, at.x + Math.sin(a) * 2, at.z - Math.cos(a) * 2)
  })
  return compass + (open ?? 0)
}
