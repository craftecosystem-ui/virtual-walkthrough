/**
 * A piece fades in without another program. `transparent`, or another blending, is part of a material's program; but once a material has been
 * drawn, three.js looks at its blending without asking for its program anew. So the card itself mixes the piece with what stands behind it (a
 * constant alpha), after all other solid things have been drawn. The piece has to have been drawn once as it is (Precompile.tsx, makeReady).
 */
import * as THREE from 'three'

export const FADE_MS = 600
/** Its shadow comes when the piece is there for the eye: a shadow cannot be drawn half. */
export const SHADOW_MS = 200
/** The card mixes light, not what the eye sees of it: half of a pale wall over a dark cloth looks far paler than half way. */
const weight = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 2.2

/**
 * What stands in front is mixed in first: then the depth test keeps out what it hides. Else the pale board of a dark cloth would shine through it.
 * In front is what stands out furthest across the piece's thinnest side, towards the visitor.
 */
function frontFirst(meshes: THREE.Object3D[], camera: THREE.Camera): THREE.Object3D[] {
  const boxes = new Map(meshes.map((o) => [o, new THREE.Box3().setFromObject(o)] as const))
  const whole = new THREE.Box3()
  boxes.forEach((b) => whole.union(b))
  const size = whole.getSize(new THREE.Vector3())
  const across = (['x', 'y', 'z'] as const).reduce((a, b) => (size[b] < size[a] ? b : a))
  const towards = camera.getWorldPosition(new THREE.Vector3())[across] > whole.getCenter(new THREE.Vector3())[across]
  const out = (o: THREE.Object3D) => (towards ? boxes.get(o)!.max[across] : -boxes.get(o)!.min[across])
  return [...meshes].sort((a, b) => out(b) - out(a))
}

/** Mixes this piece with what is behind it for a moment. The answer ends that. */
export function fade(piece: THREE.Object3D, now: () => number = () => performance.now(), shadows: () => void = () => {}): () => void {
  const from = now()
  const back: (() => void)[] = []
  const casts: THREE.Object3D[] = []
  const meshes: THREE.Object3D[] = []
  let ordered = false
  const soft: THREE.Object3D[] = []
  const cast = () => {
    // the painted one on the wall (exhibits/softShadow.ts) comes with the sun's
    soft.splice(0).forEach((o) => (o.visible = true))
    if (!casts.length) return
    casts.splice(0).forEach((o) => (o.castShadow = true))
    shadows()
  }
  piece.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return
    if (o.name === 'soft-shadow') {
      o.visible = false
      soft.push(o)
      return
    }
    const { onBeforeRender, onAfterRender, renderOrder, castShadow } = o
    if (castShadow) casts.push(o)
    o.castShadow = false
    let mixed: THREE.Material | null = null
    meshes.push(o)
    o.renderOrder = renderOrder + 1
    o.onBeforeRender = function (gl, scene, camera, geometry, m, group) {
      onBeforeRender.call(o, gl, scene, camera, geometry, m, group)
      if (!ordered) {
        ordered = true
        // from the next picture on; of the first one next to nothing is seen
        frontFirst(meshes, camera).forEach((p, k) => (p.renderOrder += (k + 1) / (meshes.length + 1)))
      }
      const past = now() - from
      const share = past / FADE_MS
      if (past >= SHADOW_MS) cast()
      // a material that has just been changed gets its program now: then the piece is simply there
      if (share >= 1 || m.transparent || m.blending !== THREE.NormalBlending || (gl.properties.get(m) as { __version?: number }).__version !== m.version) return
      mixed = m
      m.blending = THREE.CustomBlending
      m.blendSrc = THREE.ConstantAlphaFactor
      m.blendDst = THREE.OneMinusConstantAlphaFactor
      m.blendAlpha = weight(share)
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
  return () => {
    cast()
    back.splice(0).forEach((b) => b())
  }
}
