/**
 * Finding the way on foot: from where the visitor stands to a point on the floor, round tables, plinths and
 * walls and through the doorways. The nodes are the corners of every obstacle (a little way off) plus the
 * tour's waypoints; A* over the straight lines between them gives the shortest walk. Pure maths, so
 * tests/unit/way.test.ts walks the same ways as a visitor.
 */
import { MUSEUM } from '../config/museum'
import { NAV_WAYPOINTS } from '../config/tour'
import { segmentClear } from '../tour/pathing'
import { COLLIDERS, resolveCircle, whenGatesChange } from './collision'

export interface Spot {
  x: number
  z: number
}

const R = MUSEUM.visitor.collisionRadius
/** Kept from every obstacle on the way … */
const CLEAR = R + 0.06
/** … and where the way may bend, just outside it. */
const CORNER = CLEAR + 0.03
/** Each bend counts as this many metres more, so the way does not wriggle. */
const BEND = 0.15

const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z)

let nodes: Spot[] | null = null
const links = new Map<number, number[]>()
whenGatesChange(() => {
  nodes = null
  links.clear()
})

function allNodes(): Spot[] {
  if (nodes) return nodes
  const all: Spot[] = NAV_WAYPOINTS.map(([x, z]) => ({ x, z }))
  for (const c of COLLIDERS)
    for (const x of [c.minX - CORNER, c.maxX + CORNER]) for (const z of [c.minZ - CORNER, c.maxZ + CORNER]) all.push({ x, z })
  // between two rows of seats there is just room for a person: only from the middle of the gap's ends does a straight line lead in
  for (const a of COLLIDERS)
    for (const b of COLLIDERS) {
      const wide = b.minX - a.maxX
      const deep = b.minZ - a.maxZ
      if (wide > 2 * (R - 0.04) && wide < 2 * CORNER && a.minZ < b.maxZ && b.minZ < a.maxZ)
        for (const z of [Math.min(a.minZ, b.minZ) - CORNER, Math.max(a.maxZ, b.maxZ) + CORNER]) all.push({ x: a.maxX + wide / 2, z })
      if (deep > 2 * (R - 0.04) && deep < 2 * CORNER && a.minX < b.maxX && b.minX < a.maxX)
        for (const x of [Math.min(a.minX, b.minX) - CORNER, Math.max(a.maxX, b.maxX) + CORNER]) all.push({ x, z: a.maxZ + deep / 2 })
    }
  // only where one can stand
  nodes = all.filter((p) => segmentClear(p.x, p.z, p.x, p.z, CLEAR))
  return nodes
}

/** Nodes reachable in a straight line from node `i` (worked out once). */
function linksOf(i: number): number[] {
  let l = links.get(i)
  if (!l) {
    const N = allNodes()
    l = []
    for (let j = 0; j < N.length; j++) if (j !== i && segmentClear(N[i].x, N[i].z, N[j].x, N[j].z, CLEAR)) l.push(j)
    links.set(i, l)
  }
  return l
}

/** The start and the goal may be closer to a wall than a way should lead. */
const reach = (a: Spot, b: Spot) => segmentClear(a.x, a.z, b.x, b.z, CLEAR) || segmentClear(a.x, a.z, b.x, b.z, R - 0.04)

/**
 * The corners to pass on the way (without the goal itself): empty when one can walk straight there,
 * null when there is no way.
 */
export function wayTo(from: Spot, to: Spot): Spot[] | null {
  if (reach(from, to)) return []
  const N = allNodes()
  const cost = new Array<number>(N.length).fill(Infinity)
  const back = new Array<number>(N.length).fill(-1)
  const done = new Array<boolean>(N.length).fill(false)
  for (let i = 0; i < N.length; i++) if (reach(from, N[i])) cost[i] = dist(from, N[i]) + BEND
  for (;;) {
    let u = -1
    let least = Infinity
    for (let i = 0; i < N.length; i++) {
      if (done[i] || cost[i] === Infinity) continue
      const f = cost[i] + dist(N[i], to)
      if (f < least) {
        least = f
        u = i
      }
    }
    if (u < 0) return null
    done[u] = true
    if (reach(N[u], to)) {
      const path: Spot[] = []
      for (let i = u; i >= 0; i = back[i]) path.unshift({ ...N[i] })
      return path
    }
    for (const v of linksOf(u)) {
      if (done[v]) continue
      const d = cost[u] + dist(N[u], N[v]) + BEND
      if (d < cost[v]) {
        cost[v] = d
        back[v] = u
      }
    }
  }
}

/** Nearest place to a point where the visitor can stand. */
export const standingPlace = (x: number, z: number): Spot => ({ ...resolveCircle(x, z, R + 0.02) })

export interface Leg extends Spot {
  /** Metres to this corner (or to the goal). */
  dist: number
  /** Metres still to walk altogether. */
  left: number
  last: boolean
}

/** Within this distance of a corner the walk already turns to the next. */
const HANDOFF = 0.2

/** What to walk towards now. Corners that have been reached are taken off `t.via`. */
export function legOf(t: Spot & { via?: Spot[] }, at: Spot): Leg {
  const via = t.via
  while (via && via.length && dist(at, via[0]) < HANDOFF) via.shift()
  const p = via?.[0] ?? t
  let left = dist(at, p)
  if (via) for (let i = 0; i < via.length; i++) left += dist(via[i], via[i + 1] ?? t)
  return { x: p.x, z: p.z, dist: dist(at, p), left, last: p === t }
}
