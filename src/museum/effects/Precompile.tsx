/**
 * Everything the graphics card has to get ready is made ready behind the opening screen, so that no picture of the visit waits for it:
 *   1. every shader program is built off the page's thread (KHR_parallel_shader_compile), for the target the
 *      frames are drawn into. Colour space and tone mapping are part of a program: built for the canvas while post-processing draws into a
 *      buffer of its own, every one of them was built a second time in the first frame, and the page stood still for 16 to 20 seconds;
 *   2. pictures go to the card one after another;
 *   3. each program is drawn once, off the screen, for the driver finishes it (and Direct3D its variant for the shape's layout) only then.
 * 2 and 3 in short pieces with the page's own work in between. The App's frame loop and "Enter Exhibition" wait for the whole.
 */
import { useProgress } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { requestShadowRefresh } from '../lighting/SkyAndSun'
import { withZonesVisible } from '../navigation/zoneCulling'
import { useMuseum } from '../state/store'
import { isWebGPU } from '../utils/renderer'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** So long the page may be busy at a stretch, in milliseconds. */
const STRETCH = 40

type Drawable = THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite
const isDrawable = (o: THREE.Object3D): o is Drawable => (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite
const materialsOf = (o: Drawable) => (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean) as THREE.Material[]

/** Yields whenever the page has been busy for a stretch. */
function breather() {
  let since = performance.now()
  return async () => {
    if (performance.now() - since < STRETCH) return
    await sleep(0)
    since = performance.now()
  }
}

/** Something of the format the frames are drawn into: the composer's buffer, or null for the canvas. */
const standIn = (composer: boolean) => (composer ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }) : null)

function bound<T>(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, fn: () => T): T {
  const before = gl.getRenderTarget()
  gl.setRenderTarget(target)
  try {
    return fn()
  } finally {
    gl.setRenderTarget(before)
  }
}

/** What decides the programs of a draw, and their variants: materials share them by the hundred. */
function drawKey(o: Drawable, gl: THREE.WebGLRenderer): string {
  const g = o.geometry as THREE.BufferGeometry | undefined
  const layout = Object.entries(g?.attributes ?? {}).map(([name, a]) => `${name}${a.itemSize}${a.array?.constructor.name}${a.normalized ? 'n' : ''}`).sort().join()
  const made = materialsOf(o).map((m) => {
    const program = (gl.properties.get(m) as { currentProgram?: { id: number } }).currentProgram
    const s = m as THREE.MeshStandardMaterial
    return `${program?.id ?? m.uuid}${o.castShadow ? `s${m.alphaTest > 0}${!!s.alphaMap}${!!s.displacementMap}${m.side}` : ''}`
  })
  return [o.type, (o as THREE.InstancedMesh).isInstancedMesh, !!(o as THREE.InstancedMesh).instanceColor, g?.index?.array.constructor.name, layout, made.join('+')].join('|')
}

/**
 * Asks for every program of the scene, hidden pieces too, a few at a stretch, and waits for them without holding the page up.
 * What `renderer.compileAsync` does, but that asks for all of them at once: a second at a standstill. False: given up.
 */
async function buildPrograms(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, cancelled: () => boolean) {
  const kinds = new Map<string, Drawable>()
  scene.traverse((o) => {
    if (!isDrawable(o)) return
    const i = o as THREE.InstancedMesh
    const kind = [o.type, i.isInstancedMesh, !!i.instanceColor, o.receiveShadow, Object.keys((o.geometry as THREE.BufferGeometry | undefined)?.attributes ?? {}).sort()].join()
    for (const m of materialsOf(o)) if (!kinds.has(m.uuid + kind)) kinds.set(m.uuid + kind, o)
  })
  const waiting = new Set<THREE.Material>()
  const pause = breather()
  for (const o of new Set(kinds.values())) {
    if (cancelled()) return false
    // alone, without what hangs on it: a light there is already counted in the scene
    const { children } = o
    o.children = []
    try {
      // every zone shown: compile() takes the lights from what is visible
      withZonesVisible(null, () => bound(gl, target, () => gl.compile(o, camera, scene))).forEach((m) => waiting.add(m))
    } finally {
      o.children = children
    }
    await pause()
  }
  while (waiting.size) {
    if (cancelled()) return false
    for (const m of waiting) {
      const program = (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram
      if (!program || program.isReady()) waiting.delete(m)
    }
    if (waiting.size) await sleep(20)
  }
  return true
}

/** One drawable for each distinct draw, and every picture they wear. */
function whatIsDrawn(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  const draws = new Map<string, Drawable>()
  const pictures = new Set<THREE.Texture>()
  scene.traverseVisible((o) => {
    if (!isDrawable(o)) return
    const key = drawKey(o, gl)
    if (!draws.has(key)) draws.set(key, o)
    for (const m of materialsOf(o)) for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture && !(v as THREE.VideoTexture).isVideoTexture && !(v as THREE.Texture).isRenderTargetTexture && (v as THREE.Texture).image) pictures.add(v as THREE.Texture)
  })
  return { draws: [...draws.values()], pictures }
}

/** Draws `some` of the scene and nothing else (null: all of it), whatever the camera sees, with their shadows. */
function drawOnce(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, some: Set<THREE.Object3D> | null) {
  // by layer, not by `visible`: what hangs on a hidden piece, a light among it, would go too, and other programs would be built
  const masks: [THREE.Object3D, number][] = []
  const culled: THREE.Object3D[] = []
  withZonesVisible(null, () => {
    scene.traverse((o) => {
      if (!isDrawable(o)) return
      if (some && !some.has(o)) {
        masks.push([o, o.layers.mask])
        o.layers.mask = 0
      } else if (o.frustumCulled) {
        o.frustumCulled = false
        culled.push(o)
      }
    })
    try {
      gl.shadowMap.needsUpdate = true
      bound(gl, target, () => gl.render(scene, camera))
    } finally {
      for (const [o, mask] of masks) o.layers.mask = mask
      for (const o of culled) o.frustumCulled = true
    }
  })
}

export function Precompile() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  // Camera read at compile time, not a dependency: <XR> swaps the camera on session start/end,
  // which must not reset sceneCompiled (frameloop 'never' would blank the headset).
  const get = useThree((s) => s.get)

  useEffect(() => {
    const { setSceneCompiled, tier } = useMuseum.getState()
    setSceneCompiled(false)
    let cancelled = false
    const start = performance.now()
    const composer = withDevOverrides(QUALITY_PRESETS[tier]).postprocessing && !isWebGPU()
    ;(async () => {
      // Wait for loaders (artwork images, models) to go idle, max 20 s.
      for (;;) {
        if (cancelled) return
        const p = useProgress.getState()
        const elapsed = performance.now() - start
        if ((!p.active && elapsed > 900) || elapsed > 20000) break
        await sleep(150)
      }
      await sleep(300) // let Suspense commits and canvas typography settle
      if (cancelled) return
      const target = standIn(composer)
      try {
        if (isWebGPU()) await withZonesVisible(null, () => gl.compileAsync(scene, get().camera))
        else if (!(await buildPrograms(gl, scene, get().camera, target, () => cancelled))) return
        if (!isWebGPU()) {
          const { draws, pictures } = withZonesVisible(null, () => whatIsDrawn(gl, scene))
          // a camera of its own: the visitor's sees only what the walls leave in sight (navigation/zoneCulling.tsx)
          const camera = get().camera.clone()
          const pause = breather()
          for (const p of pictures) {
            if (cancelled) return
            gl.initTexture(p)
            await pause()
          }
          for (const d of draws) {
            if (cancelled) return
            drawOnce(gl, scene, camera, target, new Set([d]))
            await pause()
          }
          requestShadowRefresh()
        }
      } catch (err) {
        console.warn('[museum] async shader compile failed; falling back to on-demand compile', err)
      } finally {
        target?.dispose()
      }
      if (!cancelled) setSceneCompiled(true)
    })()
    return () => {
      cancelled = true
    }
  }, [gl, scene, get])

  return null
}
