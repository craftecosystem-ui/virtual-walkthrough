/**
 * Everything the graphics card has to get ready is made ready behind the opening screen, so that no picture of the visit waits for it:
 *   1. every shader program is built off the page's thread (KHR_parallel_shader_compile), for the target the
 *      frames are drawn into. Colour space and tone mapping are part of a program: built for the canvas while post-processing draws into a
 *      buffer of its own, every one of them was built a second time in the first frame, and the page stood still for 16 to 20 seconds;
 *   2. pictures go to the card one after another;
 *   3. each program is drawn once, off the screen, for the driver finishes it (and Direct3D its variant for the shape's layout) only then.
 * 2 and 3 in short pieces with the page's own work in between. The App's frame loop and "Enter Exhibition" wait for the whole.
 * It begins while files are still coming, with what is there already (`Ahead`): what is left when the last file is there is little.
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
import { store as files } from '../utils/store'
import { Patience } from '../utils/patience'
import { nearIsHere } from '../utils/order'
import { paintingsDone } from '../materials/paintings'
import { surfacesPainted } from '../materials/proceduralTextures'
import { composer as after } from './PostFX'
import { underway } from '../utils/underway'
import { firstRoomOnly, preparation } from './preparation'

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
    preparation.steps++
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
    compileAlone(gl, scene, camera, target, o).forEach((m) => waiting.add(m))
    await pause()
  }
  return built(gl, waiting, cancelled)
}
/** Asks for the programs of one piece, without what hangs on it: a light there is already counted in the scene. */
function compileAlone(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, o: THREE.Object3D) {
  const { children } = o
  o.children = []
  try {
    // every zone shown: compile() takes the lights from what is visible
    return withZonesVisible(null, () => bound(gl, target, () => gl.compile(o, camera, scene)))
  } finally {
    o.children = children
  }
}

/**
 * The programs that draw the shadows. `gl.compile` leaves them out: three.js asks for each with the first shadow it draws, and the page waits
 * for it at a standstill, up to two seconds. So the same ones are asked for beforehand, with materials as three.js makes them for that
 * (getDepthMaterial in WebGLShadowMap.js); it then finds them built. They stay until `dispose`.
 */
class ShadowPrograms {
  readonly waiting = new Set<THREE.Material>()
  private readonly own = new Map<string, THREE.Material>()
  private readonly target = new THREE.WebGLRenderTarget(16, 16)
  ask(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, o: Drawable) {
    if (!o.castShadow) return
    const { fog } = scene
    const worn = o.material
    // a shadow is drawn without the scene's fog, into a buffer of its own
    scene.fog = null
    try {
      for (const m of materialsOf(o) as THREE.MeshStandardMaterial[]) {
        const i = o as THREE.InstancedMesh
        const side = m.shadowSide ?? (m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide)
        const kind = [o.customDepthMaterial?.uuid, i.isInstancedMesh, !!i.instanceColor, (o as THREE.SkinnedMesh).isSkinnedMesh, side, m.wireframe, m.alphaToCoverage || m.alphaTest > 0, !!m.alphaMap, m.map ? m.map.channel : '', !!m.displacementMap, Object.keys(o.geometry.attributes).filter((a) => /normal|uv|color/.test(a))].join()
        if (this.own.has(kind)) continue
        const depth = (o.customDepthMaterial as THREE.MeshDepthMaterial | undefined) ?? new THREE.MeshDepthMaterial()
        // three puts all this on a piece's own shadow material too, just before it draws with it
        Object.assign(depth, { side, wireframe: m.wireframe, alphaTest: m.alphaToCoverage ? 0.5 : m.alphaTest, alphaMap: m.alphaMap ?? null, map: m.map ?? null, displacementMap: m.displacementMap ?? null })
        this.own.set(kind, depth)
        o.material = depth
        compileAlone(gl, scene, camera, this.target, o).forEach((d) => this.waiting.add(d))
      }
    } finally {
      o.material = worn
      scene.fog = fog
    }
  }
  /** Are all that were asked for built? */
  ready(gl: THREE.WebGLRenderer) {
    for (const m of this.waiting) if (programOf(gl, m)?.isReady() !== false) this.waiting.delete(m)
    return !this.waiting.size
  }
  dispose() {
    this.target.dispose()
    for (const [kind, m] of this.own) if (kind.startsWith(',')) m.dispose()
  }
}

/** Waits until these have their programs, without holding the page up. False: given up. */
async function built(gl: THREE.WebGLRenderer, waiting: Set<THREE.Material>, cancelled: () => boolean) {
  while (waiting.size) {
    if (cancelled()) return false
    for (const m of waiting) {
      const program = (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram
      if (!program || program.isReady()) {
        waiting.delete(m)
        preparation.steps++
      }
    }
    if (waiting.size) await sleep(20)
  }
  return true
}

/** The programs of what is done to the finished picture (PostFX.tsx): they hang on no piece of the scene. The last pass draws onto the canvas. */
async function buildPasses(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, cancelled: () => boolean) {
  if (!after.current) return true
  // which attributes a shape has is part of a program: the passes draw a triangle without normals
  const sheet = new THREE.Mesh(new THREE.BufferGeometry())
  sheet.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  sheet.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const onCanvas = new Set<THREE.Material>()
  for (const pass of after.current.passes) if (pass.renderToScreen && pass.fullscreenMaterial) onCanvas.add(pass.fullscreenMaterial)
  // passes keep others inside them, some within an effect
  const found = new Set<THREE.Material>()
  const seen = new Set<unknown>([gl])
  const look = (v: unknown, deep: number) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return
    seen.add(v)
    if ((v as THREE.Material).isMaterial) return void found.add(v as THREE.Material)
    // the museum's own scene hangs on some passes too, and the page
    if (!deep || (v as THREE.Scene).isScene || (v as THREE.Camera).isCamera || (v as THREE.Texture).isTexture || v instanceof Node) return
    if (v instanceof Set || v instanceof Map) for (const w of v.values()) look(w, deep - 1)
    else for (const [name, w] of Object.entries(v)) if (!name.startsWith('__')) look(w, deep - 1)
  }
  look(after.current, 9)
  const waiting = new Set<THREE.Material>()
  const pause = breather()
  for (const m of found) {
    if (cancelled()) return false
    sheet.material = m
    bound(gl, onCanvas.has(m) ? null : target, () => gl.compile(sheet, camera))
    waiting.add(m)
    await pause()
  }
  sheet.geometry.dispose()
  return built(gl, waiting, cancelled)
}

/**
 * A film that begins to run wears another program than its still: three.js reads a moving picture's colours in the shader. Nothing in the scene
 * has that program before the first film runs, in the middle of the flight, and the page stood still for it for up to two seconds.
 * The screens (media/VideoScreen.tsx) then find it built; the material stays, or the program would go with it.
 */
let film: THREE.Mesh | null = null
function filmSheet() {
  if (film) return film
  const map = new THREE.VideoTexture(document.createElement('video'))
  map.colorSpace = THREE.SRGBColorSpace
  return (film = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, map })))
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
  return { draws, pictures }
}

const programOf = (gl: THREE.WebGLRenderer, m: THREE.Material) => (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram
/** Is there something of this picture that the card does not have yet? */
const isNew = (gl: THREE.WebGLRenderer, p: THREE.Texture) => p.version > 0 && (gl.properties.get(p) as { __version?: number }).__version !== p.version

/** Makes ready what is there, again and again while files still come. The programs asked for first are ready when the last file is here. */
class Ahead {
  /** What has been drawn once: the last round leaves it out. */
  readonly drawn = new Set<string>()
  readonly shadows = new ShadowPrograms()
  private readonly asked = new Set<string>()
  /** A picture the card does not take is offered once in each version: it would look as if something still moved, for ever. */
  private readonly offered = new WeakMap<THREE.Texture, number>()
  private under = ''
  /** One round. False: given up. */
  async round(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, cancelled: () => boolean) {
    // which lights and reflections there are is part of a program: before they are there none is asked for
    let lights = 0
    scene.traverse((o) => void ((o as THREE.Light).isLight && lights++))
    if (!scene.environment || !lights) return true
    const under = `${lights}|${scene.environment.uuid}`
    if (under !== this.under) this.asked.clear()
    this.under = under
    const pause = breather()
    const fresh = new Map<Drawable, string>()
    const now = new Set<string>()
    scene.traverse((o) => {
      if (!isDrawable(o)) return
      const key = `${o.receiveShadow}${(o as THREE.InstancedMesh).isInstancedMesh}${!!(o as THREE.InstancedMesh).instanceColor}${Object.keys((o.geometry as THREE.BufferGeometry | undefined)?.attributes ?? {})}`
      let first = false
      for (const m of materialsOf(o)) {
        const kind = `${m.uuid}|${m.version}|${key}`
        if (this.asked.has(kind) || now.has(kind)) continue
        now.add(kind)
        first = true
      }
      if (first) fresh.set(o, key)
    })
    for (const [o, key] of fresh) {
      if (cancelled()) return false
      compileAlone(gl, scene, camera, target, o)
      this.shadows.ask(gl, scene, camera, o)
      // only now: asking for the program of a glass pane counts its version up
      for (const m of materialsOf(o)) this.asked.add(`${m.uuid}|${m.version}|${key}`)
      await pause()
    }
    const { draws, pictures } = withZonesVisible(null, () => whatIsDrawn(gl, scene))
    // a draw, and a picture on its way to the card, waits at a standstill for a program that is still being built, behind all others in the queue
    if (!this.shadows.ready(gl)) return true
    for (const o of draws.values()) if (!materialsOf(o).every((m) => programOf(gl, m)?.isReady())) return true
    for (const p of pictures) {
      if (cancelled()) return false
      if (!isNew(gl, p) || this.offered.get(p) === p.version) continue
      this.offered.set(p, p.version)
      gl.initTexture(p)
      await pause()
    }
    const own = camera.clone()
    for (const [key, o] of draws) {
      if (cancelled()) return false
      if (this.drawn.has(key)) continue
      this.drawn.add(key)
      drawOnce(gl, scene, own, target, new Set([o]))
      await pause()
    }
    return true
  }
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
    // a corner of the canvas is enough: it is the programs that count
    const view = gl.getViewport(new THREE.Vector4())
    if (!target) gl.setViewport(0, 0, 16, 16)
    try {
      gl.shadowMap.needsUpdate = true
      bound(gl, target, () => gl.render(scene, camera))
    } finally {
      if (!target) gl.setViewport(view)
      for (const [o, mask] of masks) o.layers.mask = mask
      for (const o of culled) o.frustumCulled = true
    }
  })
}

/** Waits until the card has done what it was asked for so far, without holding the page up; not for ever. */
async function cardIsDone(gl: THREE.WebGLRenderer) {
  const c = gl.getContext() as WebGL2RenderingContext
  const sign = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!sign) return
  c.flush()
  const until = performance.now() + 4000
  while (c.getSyncParameter(sign, c.SYNC_STATUS) !== c.SIGNALED && performance.now() < until && !c.isContextLost()) await sleep(8)
  c.deleteSync(sign)
}

/**
 * The first real pictures, behind the opening screen. The flight begins high above, with every room in sight: hundreds of shapes went to the card
 * in its first picture, which it then drew at full size for the first time, and all stood still. So every piece is drawn into the very buffer of
 * the pictures, some at a time, and then the whole picture once.
 */
async function rehearse(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, composer: NonNullable<typeof after.current>, cancelled: () => boolean) {
  const pieces: Drawable[] = []
  withZonesVisible(null, () => scene.traverseVisible((o) => void (isDrawable(o) && pieces.push(o))))
  for (let k = 0; k < pieces.length; k += 100) {
    if (cancelled()) return
    drawOnce(gl, scene, camera, composer.inputBuffer, new Set(pieces.slice(k, k + 100)))
    preparation.steps++
    await cardIsDone(gl)
  }
  if (cancelled()) return
  gl.shadowMap.needsUpdate = true
  withZonesVisible(null, () => composer.render(0))
  await cardIsDone(gl)
}

/** The same for a piece that comes in after the door was opened: its pictures, its programs, and drawn once. */
export async function makeReady(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, piece: THREE.Object3D, cancelled: () => boolean) {
  const target = standIn(!!after.current)
  try {
    const parts = new Set<THREE.Object3D>()
    const pictures = new Set<THREE.Texture>()
    piece.traverse((o) => {
      if (!isDrawable(o)) return
      parts.add(o)
      for (const m of materialsOf(o)) for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture && !(v as THREE.Texture).isRenderTargetTexture && (v as THREE.Texture).image) pictures.add(v as THREE.Texture)
    })
    const pause = breather()
    for (const p of pictures) {
      if (cancelled()) return
      gl.initTexture(p)
      await pause()
    }
    const waiting = withZonesVisible(null, () => bound(gl, target, () => gl.compile(piece, camera, scene)))
    const until = performance.now() + 4000
    await built(gl, waiting, () => cancelled() || performance.now() > until)
    if (cancelled()) return
    const { visible } = piece
    piece.visible = true
    try {
      drawOnce(gl, scene, camera.clone(), target, parts)
    } finally {
      piece.visible = visible
      // only this piece's shadows were drawn
      requestShadowRefresh(2)
    }
  } finally {
    target?.dispose()
  }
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
    preparation.standing = false
    let cancelled = false
    const start = performance.now()
    const composer = withDevOverrides(QUALITY_PRESETS[tier]).postprocessing && !isWebGPU()
    ;(async () => {
      // Wait for loaders (artwork images, models) to go idle, or until nothing has come for 20 s: what is made ready before a work's
      // picture is there has to be made again with it.
      const patience = new Patience(20000)
      // where the first room is enough: what is seen from the first place has been here for so many beats
      let near = 0
      let painted = false
      void Promise.all([surfacesPainted(), paintingsDone()]).then(() => (painted = true))
      const target = standIn(composer)
      const ahead = new Ahead()
      let seen = -1
      let begun = 0
      for (;;) {
        if (cancelled) return void (target?.dispose(), ahead.shadows.dispose())
        const p = useProgress.getState()
        const elapsed = performance.now() - start
        near = firstRoomOnly() && nearIsHere() ? near + 1 : 0
        if (patience.over(painted && ((!p.active && elapsed > 900) || near > 6), p.loaded + files.moved + preparation.steps, 150)) break
        await sleep(150)
        // what has come since the last look; and now and then what the card has finished meanwhile
        if (isWebGPU() || (p.loaded === seen && ++begun % 5)) continue
        seen = p.loaded
        performance.mark('museum-ahead')
        try {
          await ahead.round(gl, scene, get().camera, target, () => cancelled)
        } catch (err) {
          console.warn('[museum] could not be made ready ahead', err)
        }
      }
      // what came with the last files is painted too
      await paintingsDone()
      files.open()
      await sleep(300) // let Suspense commits and canvas typography settle
      if (cancelled) return void (target?.dispose(), ahead.shadows.dispose())
      preparation.standing = underway.now.size > 0
      // for scripts/look/way-in.mjs: from here to the door the opening screen has to stay lively
      performance.mark('museum-prepares')
      try {
        if (isWebGPU()) await withZonesVisible(null, () => gl.compileAsync(scene, get().camera))
        else if (!(await buildPrograms(gl, scene, get().camera, target, () => cancelled))) return
        if (!isWebGPU()) {
          const ask = breather()
          const casters: Drawable[] = []
          scene.traverse((o) => void (isDrawable(o) && o.castShadow && casters.push(o)))
          for (const o of casters) {
            if (cancelled) return
            ahead.shadows.ask(gl, scene, get().camera, o)
            await ask()
          }
          if (!(await built(gl, ahead.shadows.waiting, () => cancelled))) return
        }
        const sheet = filmSheet()
        if (!isWebGPU() && !(await built(gl, compileAlone(gl, scene, get().camera, target, sheet) as Set<THREE.Material>, () => cancelled))) return
        if (target && !(await buildPasses(gl, target, () => cancelled))) return
        if (!isWebGPU()) {
          performance.mark('museum-programs')
          const { draws: all, pictures } = withZonesVisible(null, () => whatIsDrawn(gl, scene))
          const draws = [...all].filter(([key]) => !ahead.drawn.has(key)).map(([, o]) => o)
          // a camera of its own: the visitor's sees only what the walls leave in sight (navigation/zoneCulling.tsx)
          const camera = get().camera.clone()
          const pause = breather()
          for (const p of pictures) {
            if (cancelled) return
            if (!isNew(gl, p)) continue
            gl.initTexture(p)
            await pause()
          }
          performance.mark('museum-pictures')
          // as many at once as go quickly: each time the shadow maps are drawn anew
          for (let k = 0, n = 1; k < draws.length; ) {
            if (cancelled) return
            const t = performance.now()
            drawOnce(gl, scene, camera, target, new Set(draws.slice(k, k + n)))
            k += n
            n = performance.now() - t < STRETCH / 4 ? Math.min(8, n * 2) : 1
            await pause()
          }
          scene.add(sheet)
          try {
            drawOnce(gl, scene, camera, target, new Set([sheet]))
          } finally {
            scene.remove(sheet)
          }
          performance.mark('museum-drawn')
          // with post-processing alone (High, Ultra): there it is proven; on Medium it took 6 s without a graphics chip, and nothing was seen to be won
          // and before the visit alone: who only chose another quality stands in a room, no flight over the house follows, and it took 12 s more on a Mac
          if (after.current && useMuseum.getState().phase !== 'entered') await rehearse(gl, scene, camera, after.current, () => cancelled)
          if (cancelled) return
          performance.mark('museum-prepared')
          requestShadowRefresh()
        }
      } catch (err) {
        console.warn('[museum] async shader compile failed; falling back to on-demand compile', err)
      } finally {
        target?.dispose()
        ahead.shadows.dispose()
      }
      if (!cancelled) setSceneCompiled(true)
    })()
    // whatever may never answer, a program, a painter: when nothing at all has moved for a minute, the picture comes back without it
    const silence = new Patience(60000)
    const guard = window.setInterval(() => {
      const made = useMuseum.getState().sceneCompiled
      if (!silence.over(made, useProgress.getState().loaded + files.moved + preparation.steps, 1000)) return
      window.clearInterval(guard)
      if (made) return
      console.warn('[museum] nothing has moved for a minute while the museum was made ready; going on without the rest')
      setSceneCompiled(true)
    }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(guard)
    }
  }, [gl, scene, get])

  return null
}
