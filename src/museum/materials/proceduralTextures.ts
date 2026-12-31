/**
 * PROCEDURAL PBR TEXTURES — generated at runtime into typed arrays (no network,
 * no image files). Every set is seamlessly tileable and physically scaled: one
 * texture tile covers `TEXTURE_TILE_METRES[kind]` metres, so with metre UVs a
 * material uses `texture.repeat = 1 / tileMetres`.
 *
 * Maps per set:
 *   map          albedo, sRGB
 *   roughnessMap linear, value in all channels (three reads G)
 *   normalMap    linear, OpenGL convention (+Y = +V), derived from a height field
 */

import '../utils/ownWorkers'
import { whenReady } from '../utils/workerReady'
import * as THREE from 'three'
import { paintSurface, TEXTURE_TILE_METRES, type SurfaceBytes, type TextureKind } from './surfaceFields'

export { TEXTURE_TILE_METRES, type TextureKind }

export interface PBRTextureSet {
  kind: TextureKind
  size: number
  tileMetres: number
  map: THREE.DataTexture
  roughnessMap: THREE.DataTexture
  normalMap: THREE.DataTexture
}

function makeDataTexture(size: number, srgb: boolean, name: string): THREE.DataTexture {
  const t = new THREE.DataTexture(null, size, size, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.name = name
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}

const cache = new Map<string, PBRTextureSet>()

/* The surfaces are painted in workers, several at a time. Until a set is there its textures have no version, so three.js asks for nothing of
 * them; Precompile.tsx waits for all of them before anything is drawn. */
let brushes: Worker[] | null = null
const waiting = new Map<string, (bytes: SurfaceBytes | null) => void>()
const painting = new Set<Promise<void>>()
const listening = new Map<Worker, Promise<boolean>>()

function workers(): Worker[] {
  if (brushes) return brushes
  brushes = []
  if (typeof Worker === 'undefined') return brushes
  try {
    for (let k = 0; k < Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); k++) {
      const w = new Worker(new URL('./surfaces.worker.ts', import.meta.url), { type: 'module' })
      const ready = whenReady(w, 'surfaces')
      listening.set(w, ready)
      w.onmessage = (e: MessageEvent<{ key: string; bytes: SurfaceBytes | null }>) => waiting.get(e.data.key)?.(e.data.bytes)
      // a worker that cannot run: the page paints itself, one surface after another
      const without = () => {
        brushes = []
        for (const say of [...waiting.values()]) say(null)
      }
      w.onerror = without
      void ready.then((yes) => yes || without())
      brushes.push(w)
    }
  } catch {
    brushes = []
  }
  return brushes
}

let turn = 0
function paint(set: PBRTextureSet) {
  const { kind, size } = set
  // the same surface may be asked for again after another quality, before it is painted
  const key = `${kind}:${size}:${turn++}`
  const done = (async () => {
    const all = workers()
    let bytes = all.length
      ? await new Promise<SurfaceBytes | null>((say) => {
          waiting.set(key, say)
          const by = all[turn % all.length]
          void listening.get(by)!.then((yes) => yes && by.postMessage({ key, kind, size }))
        })
      : null
    waiting.delete(key)
    if (!bytes) {
      await new Promise((go) => setTimeout(go))
      bytes = paintSurface(kind, size)
    }
    for (const [t, data] of [[set.map, bytes.map], [set.roughnessMap, bytes.roughness], [set.normalMap, bytes.normal]] as const) {
      t.image.data = data
      t.needsUpdate = true
    }
  })()
  painting.add(done)
  void done.finally(() => painting.delete(done))
}
/** All surfaces asked for so far are painted. */
export async function surfacesPainted(): Promise<void> {
  while (painting.size) await Promise.all(painting)
}

/**
 * Get (painting on first use) the PBR texture set for `kind` at `size` px.
 * Cached per (kind, size). `anisotropy` is applied to all three maps each call
 * (re-upload is triggered only when it actually changes).
 */
export function getTextureSet(kind: TextureKind, size: number, anisotropy = 4): PBRTextureSet {
  const key = `${kind}:${size}`
  let set = cache.get(key)
  if (!set) {
    set = {
      kind,
      size,
      tileMetres: TEXTURE_TILE_METRES[kind],
      map: makeDataTexture(size, true, `${kind}-albedo`),
      roughnessMap: makeDataTexture(size, false, `${kind}-roughness`),
      normalMap: makeDataTexture(size, false, `${kind}-normal`),
    }
    paint(set)
    cache.set(key, set)
  }
  for (const t of [set.map, set.roughnessMap, set.normalMap]) {
    if (t.anisotropy !== anisotropy) {
      t.anisotropy = anisotropy
      if (t.version > 0) t.needsUpdate = true
    }
  }
  return set
}

/** Dispose cached texture sets, except those whose size is in `keepSizes` (keep none if omitted). */
export function disposeTextureSets(...keepSizes: number[]): void {
  for (const [key, set] of cache) {
    if (keepSizes.includes(set.size)) continue
    set.map.dispose()
    set.roughnessMap.dispose()
    set.normalMap.dispose()
    cache.delete(key)
  }
}

/* ------------------------------------------------------------------ */
/* Fluted panelling normal map                                         */
/* ------------------------------------------------------------------ */

let fluteNormal: THREE.DataTexture | null = null

/**
 * Tiny tangent-space normal map of ONE flute across U (concave reed between flat fillets),
 * constant along V. Set `repeat.x = 1 / fluteMetres` to tile it across a panel.
 * Shared and never disposed (1 KB).
 */
export function getFluteNormalMap(): THREE.DataTexture {
  if (fluteNormal) return fluteNormal
  const W = 64
  const H = 4
  const data = new Uint8Array(W * H * 4)
  const fillet = 0.1
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W
    let nx = 0
    let nz = 1
    if (u > fillet && u < 1 - fillet) {
      const t = ((u - fillet) / (1 - 2 * fillet)) * 2 - 1 // -1..1 across the groove
      nx = -t * 0.85
      nz = Math.sqrt(Math.max(0, 1 - nx * nx))
    }
    for (let y = 0; y < H; y++) {
      const o = (y * W + x) * 4
      data[o] = Math.round((nx * 0.5 + 0.5) * 255)
      data[o + 1] = 128
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      data[o + 3] = 255
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.name = 'flute-normal'
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = THREE.NoColorSpace
  t.needsUpdate = true
  fluteNormal = t
  return t
}
