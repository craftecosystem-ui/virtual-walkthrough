/** The motifs (motifPaint.ts), and their outlines as shapes for three.js. */
import * as THREE from 'three'
import type { MotifId } from '../config/exhibits'
import { bar, getMotif, layerPrims, offsetPolygon, pointInPolygon, primCenter, primPoints, TAU, type Motif, type MotifLayer, type MotifPrimitive, type Pt } from './motifPaint'

export * from './motifPaint'

/* ------------------------------------------------------------------ */
/* THREE.Shape conversion (for extruded block relief)                  */
/* ------------------------------------------------------------------ */

function toV2(pts: Pt[], k: number, sx: number) {
  return pts.map(([x, y]) => new THREE.Vector2(x * k * sx, y * k))
}

function primPath<T extends THREE.Path>(target: T, p: MotifPrimitive, k: number, grow = 0, sx = 1): T {
  if (p.type === 'circle') target.absarc(p.cx * k * sx, p.cy * k, (p.r + grow) * k, 0, TAU, false)
  else if (p.type === 'ellipse') target.absellipse(p.cx * k * sx, p.cy * k, (p.rx + grow) * k, (p.ry + grow) * k, 0, TAU, false, p.rot * sx)
  else target.setFromPoints(toV2(grow ? offsetPolygon(p.points, grow) : p.points, k, sx))
  return target
}

/**
 * Converts a motif to THREE.Shape[] scaled so the unit square spans `size` (in scene units).
 * Stroked primitives become rings; holes are attached to the enclosing solid primitive.
 * `mirror` flips x — a carved block face is the mirror image of the print it makes.
 */
export function motifToShapes(motifOrId: Motif | MotifId, size: number, layer: MotifLayer = 'all', mirror = false): THREE.Shape[] {
  const motif = getMotif(motifOrId)
  const sx = mirror ? -1 : 1
  const shapes: THREE.Shape[] = []
  for (const prims of layerPrims(motif, layer)) {
    const solids: { prim: MotifPrimitive; shape: THREE.Shape }[] = []
    for (const p of prims) {
      if (p.hole) {
        const c = primCenter(p)
        for (let i = solids.length - 1; i >= 0; i--) {
          if (!solids[i].prim.stroke && pointInPolygon(c, primPoints(solids[i].prim))) {
            solids[i].shape.holes.push(primPath(new THREE.Path(), p, size, 0, sx))
            break
          }
        }
        continue
      }
      let shape: THREE.Shape
      if (p.stroke && p.type === 'polygon') {
        // polygon strokes: one overlapping bar per edge (robust to self-intersecting offsets)
        const pts = p.points
        const w = p.stroke
        for (let i = 0; i < pts.length; i++) {
          const [x0, y0] = pts[i]
          const [x1, y1] = pts[(i + 1) % pts.length]
          const len = Math.hypot(x1 - x0, y1 - y0)
          if (len < 1e-6) continue
          const ex = ((x1 - x0) / len) * w * 0.45
          const ey = ((y1 - y0) / len) * w * 0.45
          const q = bar(x0 - ex, y0 - ey, x1 + ex, y1 + ey, w)
          shapes.push(new THREE.Shape(toV2(q, size, sx)))
        }
        continue
      } else if (p.stroke) {
        const half = p.stroke / 2
        shape = primPath(new THREE.Shape(), p, size, half, sx)
        shape.holes.push(primPath(new THREE.Path(), p, size, -half, sx))
      } else {
        shape = primPath(new THREE.Shape(), p, size, 0, sx)
      }
      shapes.push(shape)
      solids.push({ prim: p, shape })
    }
  }
  return shapes
}
