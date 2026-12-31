/**
 * A piece fades in without another program. `transparent`, or another blending, is part of a material's program; but once a material has been
 * drawn, three.js looks at its blending without asking for its program anew. So the card itself mixes the piece with what stands behind it (a
 * constant alpha), after all other solid things have been drawn. The piece has to have been drawn once as it is (Precompile.tsx, makeReady).
 */
import * as THREE from 'three'

export const FADE_MS = 600

/** Mixes this piece with what is behind it for a moment. The answer ends that. */
export function fade(piece: THREE.Object3D, now: () => number = () => performance.now()): () => void {
  const from = now()
  const back: (() => void)[] = []
  piece.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return
    const { onBeforeRender, onAfterRender, renderOrder } = o
    let mixed: THREE.Material | null = null
    o.renderOrder = renderOrder + 1
    o.onBeforeRender = function (gl, scene, camera, geometry, m, group) {
      onBeforeRender.call(o, gl, scene, camera, geometry, m, group)
      const share = (now() - from) / FADE_MS
      // a material that has just been changed gets its program now: then the piece is simply there
      if (share >= 1 || m.transparent || m.blending !== THREE.NormalBlending || (gl.properties.get(m) as { __version?: number }).__version !== m.version) return
      mixed = m
      m.blending = THREE.CustomBlending
      m.blendSrc = THREE.ConstantAlphaFactor
      m.blendDst = THREE.OneMinusConstantAlphaFactor
      m.blendAlpha = Math.max(0, share)
    }
    // materials are shared: the next piece that wears this one is solid
    o.onAfterRender = function (gl, scene, camera, geometry, m, group) {
      if (mixed) {
        mixed.blending = THREE.NormalBlending
        mixed.blendSrc = THREE.SrcAlphaFactor
        mixed.blendDst = THREE.OneMinusSrcAlphaFactor
        mixed.blendAlpha = 0
        mixed = null
      }
      onAfterRender.call(o, gl, scene, camera, geometry, m, group)
    }
    back.push(() => Object.assign(o, { onBeforeRender, onAfterRender, renderOrder }))
  })
  return () => back.splice(0).forEach((b) => b())
}
