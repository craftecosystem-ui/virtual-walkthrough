/**
 * PLACEHOLDER impression swatch — a small piece of cotton showing the block's motif
 * stamped in a short repeat, bridging tool (block) → print (textile).
 * Lies flat on a table, facing +y, 1 mm above its origin.
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import type { MotifId } from '../config/exhibits'
import { paintedOnto } from '../materials/paintings'
import { swatchSize } from '../models/clothPainting'

export interface ImpressionSwatchProps {
  motif: MotifId
  inkColor: string
  /** [width (x), depth (z)] in metres. */
  size?: [number, number]
}

const cache = new Map<string, THREE.CanvasTexture>()

function swatchTexture(motif: MotifId, inkColor: string, aspect: number): THREE.CanvasTexture {
  const a = Math.round(aspect * 100) / 100
  const key = `${motif}|${inkColor}|${a}`
  const hit = cache.get(key)
  if (hit) return hit

  const cv = document.createElement('canvas')
  ;[cv.width, cv.height] = swatchSize(a)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  paintedOnto('swatch', [motif, inkColor, a, key], [tex])
  cache.set(key, tex)
  return tex
}

export function ImpressionSwatch({ motif, inkColor, size = [0.3, 0.22] }: ImpressionSwatchProps) {
  const [w, d] = size
  const map = useMemo(() => swatchTexture(motif, inkColor, w / d), [motif, inkColor, w, d])
  return (
    <mesh name="impression-swatch" rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial map={map} roughness={0.96} metalness={0} alphaTest={0.5} />
    </mesh>
  )
}
