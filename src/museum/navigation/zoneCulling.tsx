/**
 * Zone-based render culling.
 *
 * Each wing's interior/content is wrapped in <ZoneGroup zones={[...]}>. Every frame the
 * place is looked up in a table worked out from the walls (sight.ts), which gives the zones that
 * can be seen from there and from a metre further on, through one doorway or several; groups
 * outside that set are hidden — no draw calls, no shadow casting. So whatever a doorway shows is
 * drawn before it comes into view. Where nobody can stand, the zone's own list (ZONE_VISIBILITY) holds.
 */
import { stand } from '../sutradhar/settings'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type * as THREE from 'three'
import { ZONES, ZONE_VISIBILITY, zoneAt, type ZoneId } from '../config/layout'
import { visitor } from '../state/visitor'
import { requestShadowRefresh } from '../lighting/SkyAndSun'
import { seenFrom } from './sight'

const groups = new Map<THREE.Group, ZoneId[]>()
let visible = new Set<ZoneId>(ZONES.map((z) => z.id))
let current: ZoneId | null = null
const MARGIN = 1.6

function applyVisibility() {
  for (const [g, zones] of groups) g.visible = zones.some((z) => visible.has(z))
}

/** Zones whose rectangle (grown by MARGIN) contains the point — catches doorway thresholds. */
function nearbyZones(x: number, z: number): ZoneId[] {
  return ZONES.filter((zn) => x >= zn.rect.minX - MARGIN && x <= zn.rect.maxX + MARGIN && z >= zn.rect.minZ - MARGIN && z <= zn.rect.maxZ + MARGIN).map((zn) => zn.id)
}

/** Outside every room (forecourt, or inside a wall/door threshold): the closest zone rectangle. */
function nearestZone(x: number, z: number): ZoneId | null {
  let best: ZoneId | null = null
  let bestD = Infinity
  for (const zn of ZONES) {
    const dx = Math.max(zn.rect.minX - x, 0, x - zn.rect.maxX)
    const dz = Math.max(zn.rect.minZ - z, 0, z - zn.rect.maxZ)
    const d = dx * dx + dz * dz
    if (d < bestD) {
      bestD = d
      best = zn.id
    }
  }
  return best
}

/** The zones to draw for a visitor at this place. */
export function zonesDrawn(x: number, z: number, zone: ZoneId | null): ReadonlySet<ZoneId> {
  const seen = seenFrom(x, z)
  if (seen) return seen
  const set = new Set<ZoneId>()
  for (const id of zone ? [zone, ...nearbyZones(x, z)] : ZONES.map((q) => q.id)) for (const v of ZONE_VISIBILITY[id] ?? [id]) set.add(v)
  return set
}

/** Show every zone regardless of the visitor (e.g. the arrival flight over the roofs). */
let forceAll = false
export function setCullingOverride(all: boolean) {
  forceAll = all
}

export function ZoneCuller({ enabled = true }: { enabled?: boolean }) {
  const last = useRef('')
  const stood = useRef<ZoneId | null>(null)
  const shown = useRef<ReadonlySet<ZoneId> | null>(null)
  useFrame(() => {
    const here = zoneAt(visitor.x, visitor.z)?.id ?? nearestZone(visitor.x, visitor.z)
    if (here && here !== stood.current) stand({ room: (stood.current = here) })
    if (!enabled || forceAll) {
      if (last.current !== 'all') {
        visible = new Set(ZONES.map((z) => z.id))
        applyVisibility()
        last.current = 'all'
      }
      return
    }
    if (here) current = here
    const set = zonesDrawn(visitor.x, visitor.z, current)
    if (set === shown.current && last.current !== 'all') return
    shown.current = set
    const key = [...set].sort().join(',')
    if (key !== last.current) {
      last.current = key
      // what is no longer drawn leaves its shadow where nobody looks: only a room that comes in needs new ones
      const more = [...set].some((z) => !visible.has(z))
      visible = new Set(set)
      applyVisibility()
      if (more) requestShadowRefresh(2)
    }
  })
  return null
}

/** Render children only while one of `zones` is visible from the visitor's position. */
export function ZoneGroup({ zones, children }: { zones: ZoneId[]; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const key = zones.join(',')
  useLayoutEffect(() => {
    const g = ref.current
    if (!g) return
    groups.set(g, key.split(',') as ZoneId[])
    g.visible = (key.split(',') as ZoneId[]).some((z) => visible.has(z))
    return () => {
      groups.delete(g)
    }
  }, [key])
  return <group ref={ref}>{children}</group>
}

export function isZoneVisible(z: ZoneId) {
  return visible.has(z)
}

/**
 * Temporarily show exactly the zones visible from `zone` (or every zone for null), run `fn`,
 * then restore the visitor's culling set. Used for off-screen captures (probes, path tracing).
 */
export function withZonesVisible<T>(zone: ZoneId | null, fn: () => T): T {
  const saved = visible
  visible = new Set<ZoneId>(zone ? (ZONE_VISIBILITY[zone] ?? [zone]) : ZONES.map((z) => z.id))
  applyVisibility()
  try {
    return fn()
  } finally {
    visible = saved
    applyVisibility()
  }
}
