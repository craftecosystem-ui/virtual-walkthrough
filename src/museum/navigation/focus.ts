import { MUSEUM } from '../config/museum'
import { getItem } from '../interaction/registry'
import { visitor } from '../state/visitor'
import { useMuseum, type SelectionKind } from '../state/store'
import { buzz } from '../utils/buzz'
import { resolveCircle } from './collision'
import { standingPlace, wayTo } from './way'
import { whenWhole } from './whole'
import { setting } from '../sutradhar/settings'

/** Walk the visitor to a comfortable viewing position in front of an item and turn to face it. */
export function focusOn(kind: SelectionKind, id: string, onArrive?: () => void) {
  const item = getItem(kind, id)
  if (!item) return false
  if (!setting('works', 'approach')) {
    if (onArrive) window.setTimeout(onArrive, 0)
    return true
  }
  const [cx, cy, cz] = item.center
  const [nx, , nz] = item.normal
  const [w, h] = item.size
  const dist = item.viewDistance ?? Math.min(3.0, Math.max(1.7, Math.max(w, h) * 1.05 + 0.85))
  const p = resolveCircle(cx + nx * dist, cz + nz * dist, MUSEUM.visitor.collisionRadius + 0.02)
  const dx = cx - p.x
  const dz = cz - p.z
  const horiz = Math.max(0.3, Math.hypot(dx, dz))
  const yaw = Math.atan2(-dx, -dz)
  const pitch = Math.atan2(cy - MUSEUM.visitor.eyeHeight, horiz) * 0.85
  buzz('work')
  if (useMuseum.getState().reducedMotion) {
    // Reduced motion: no camera glide — cut straight to the viewing position.
    whenWhole(p, () => {
      Object.assign(visitor, { x: p.x, z: p.z, yaw, pitch, vx: 0, vz: 0, walkTarget: null })
      if (onArrive) window.setTimeout(onArrive, 0)
    })
    return true
  }
  visitor.walkTarget = { x: p.x, z: p.z, yaw, pitch, onArrive, ...route(p) }
  return true
}

/** The way round whatever stands between the visitor and `p`. Without one, the walk goes straight and slides along walls. */
export function route(p: { x: number; z: number }) {
  const via = wayTo(visitor, p) ?? []
  return { via, steer: via.length > 0 && !useMuseum.getState().reducedMotion, retry: true }
}

/** Walk to a floor point (click-to-walk). Returns the nearest place to it where one can stand. */
export function walkTo(x: number, z: number) {
  const p = standingPlace(x, z)
  visitor.walkTarget = { x: p.x, z: p.z, ...route(p) }
  return p
}
