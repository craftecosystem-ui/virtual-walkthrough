/**
 * DECOR TEXTURES — canvas-generated, tileable pattern maps for the wall-decor system
 * (config/decor.ts → architecture/WallDecor.tsx). All maps are generated once per size,
 * cached, mipmapped, and physically scaled: `repeat = 1 / tileMetres` on metre UVs.
 *
 * Every motif comes from exhibits/motifs.ts (drawMotif) — the SAME placeholder block
 * library used by the textiles — so the architecture quotes the exhibition's own blocks.
 * Stamps are drawn at all wrap offsets with a per-stamp seeded RNG, so hand-printing
 * imperfections (voids, mottle, grain, bleed, misregistration) stay seamless.
 */
import * as THREE from 'three'
import { coverageMips, DECOR_TILE_METRES, decorHeight, makeCanvas, normalBytes, readHeight, type DecorTextureKind } from './decorPainting'
import { copyOnto, painted } from './paintings'
import { fetched } from '../utils/again'

export { DECOR_BASE_PX, DECOR_TILE_METRES, type DecorTextureKind } from './decorPainting'

export interface DecorTextureSet {
  kind: DecorTextureKind
  width: number
  height: number
  map: THREE.Texture
  normalMap?: THREE.Texture
  alphaMap?: THREE.Texture
}

function finishTexture(t: THREE.Texture, kind: DecorTextureKind, srgb: boolean, suffix: string) {
  const [tw, th] = DECOR_TILE_METRES[kind]
  t.name = `decor-${kind}-${suffix}`
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.repeat.set(1 / tw, 1 / th)
  return t
}

function normalTexture(bytes: Uint8Array<ArrayBuffer> | null, W: number, H: number, kind: DecorTextureKind): THREE.DataTexture {
  return finishTexture(new THREE.DataTexture(bytes, W, H, THREE.RGBAFormat, THREE.UnsignedByteType), kind, false, 'normal') as THREE.DataTexture
}

function alphaTexture(levels: HTMLCanvasElement[], kind: DecorTextureKind): THREE.CanvasTexture {
  const t = finishTexture(new THREE.CanvasTexture(levels[0]), kind, false, 'alpha') as THREE.CanvasTexture
  t.mipmaps = levels as unknown as THREE.CanvasTexture['mipmaps']
  t.generateMipmaps = false
  return t
}

const blank = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** The textures at once, without a version: three.js asks for nothing of them until they are painted (paintings.ts). */
function paintDecor(kind: DecorTextureKind, width: number): DecorTextureSet {
  const height = decorHeight(kind, width)
  const map = finishTexture(new THREE.CanvasTexture(blank(width, height)), kind, true, 'albedo')
  const set: DecorTextureSet = { kind, width, height, map }
  if (kind === 'stoneFrieze' || kind === 'incisedBand' || kind === 'jali') set.normalMap = normalTexture(null, width, height, kind)
  if (kind === 'jali') {
    const levels = [blank(width, height)]
    for (let [w, h] = [width, height]; w > 1 || h > 1; levels.push(blank(w, h))) [w, h] = [Math.max(1, w >> 1), Math.max(1, h >> 1)]
    set.alphaMap = alphaTexture(levels, kind)
  }
  const all = [set.map, set.normalMap, set.alphaMap].filter((t) => !!t)
  for (const t of all) t.version = 0
  void painted('decor', [kind, width], ({ pictures: [albedo, ...levels], bytes }) => {
    copyOnto(map.image as HTMLCanvasElement, albedo)
    levels.forEach((l, k) => copyOnto(set.alphaMap!.mipmaps![k] as unknown as HTMLCanvasElement, l))
    if (set.normalMap) (set.normalMap.image as { data: Uint8Array | null }).data = bytes!
    for (const t of all) t.needsUpdate = true
  })
  return set
}

/* ------------------------------------------------------------------ */
/* cache                                                               */
/* ------------------------------------------------------------------ */

const cache = new Map<string, DecorTextureSet>()

/** Generated once per (kind, width) and cached. */
export function getDecorTexture(kind: DecorTextureKind, width: number, anisotropy: number): DecorTextureSet {
  const key = `${kind}:${width}`
  let set = cache.get(key)
  if (!set) {
    set = paintDecor(kind, width)
    cache.set(key, set)
  }
  for (const t of [set.map, set.normalMap, set.alphaMap]) {
    if (t && t.anisotropy !== anisotropy) {
      t.anisotropy = anisotropy
      if (t.version > 0) t.needsUpdate = true
    }
  }
  return set
}

/** Dispose cached decor textures whose key is not in `keep`. */
export function disposeDecorTextures(keep: Set<string>) {
  for (const [key, set] of cache) {
    if (keep.has(key)) continue
    set.map.dispose()
    set.normalMap?.dispose()
    set.alphaMap?.dispose()
    cache.delete(key)
  }
}

export const decorTextureKey = (kind: DecorTextureKind, width: number) => `${kind}:${width}`

/* ------------------------------------------------------------------ */
/* SVG medallions (config/decor.ts 'medallion')                        */
/* ------------------------------------------------------------------ */

export interface MedallionTextures {
  /** Silhouette mask for alphaMap/alphaTest (coverage-preserving mips). */
  alphaMap: THREE.Texture
  /** Relief normal map derived from the softened silhouette. */
  normalMap: THREE.Texture
}

const medallionCache = new Map<string, Promise<MedallionTextures>>()

function unTile(t: THREE.Texture) {
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.repeat.set(1, 1)
  t.needsUpdate = true
  return t
}

/**
 * Rasterise a single-colour SVG (fill="currentColor") into a square mask at `size` px and
 * derive a relief normal map (`normalSize` px) from it. Cached per (url, sizes); the SVG
 * is fetched once, drawn through an <img> (no DOM insertion, no script execution).
 * `sizeM` is the physical diameter the relief depth is calibrated to.
 */
export function loadMedallionTextures(url: string, size: number, normalSize: number, sizeM: number, anisotropy: number): Promise<MedallionTextures> {
  const key = `${url}:${size}:${normalSize}`
  let p = medallionCache.get(key)
  if (!p) {
    p = (async () => {
      const src = await (await fetched(url)).text()
      // white silhouette, strokes slightly dilated so the fine line work reads across a room
      const svg = src.replace(/currentColor/g, '#ffffff').replace(/<svg\b/,'<svg stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"')
      const blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      try {
        const img = new Image()
        img.decoding = 'async'
        img.src = blobUrl
        await img.decode()
        const [mc, m] = makeCanvas(size, size)
        m.fillStyle = '#000000'
        m.fillRect(0, 0, size, size)
        m.drawImage(img, 0, 0, size, size)
        const alphaMap = unTile(alphaTexture(coverageMips(mc, true), 'jali'))
        alphaMap.name = `medallion-alpha-${size}`
        // relief: softened silhouette → rounded, hand-chased edges
        const [nc, n] = makeCanvas(normalSize, normalSize)
        n.drawImage(mc, 0, 0, normalSize, normalSize)
        const [bc, b] = makeCanvas(normalSize, normalSize)
        if ('filter' in b) b.filter = `blur(${Math.max(1, normalSize / 400)}px)`
        b.drawImage(nc, 0, 0)
        const normalMap = unTile(normalTexture(normalBytes(readHeight(bc), normalSize, normalSize, sizeM / normalSize, 0.008), normalSize, normalSize, 'jali'))
        normalMap.name = `medallion-normal-${normalSize}`
        for (const t of [alphaMap, normalMap]) t.anisotropy = anisotropy
        return { alphaMap, normalMap }
      } finally {
        URL.revokeObjectURL(blobUrl)
      }
    })()
    p.catch(() => medallionCache.delete(key))
    medallionCache.set(key, p)
  }
  return p
}

/** Soft radial halo (shared) for backlit medallions. */
let halo: THREE.CanvasTexture | null = null
export function getHaloTexture(): THREE.CanvasTexture {
  if (halo) return halo
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,0.0)')
  g.addColorStop(0.42, 'rgba(255,255,255,0.55)')
  g.addColorStop(0.62, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  halo = new THREE.CanvasTexture(c)
  halo.colorSpace = THREE.SRGBColorSpace
  halo.name = 'medallion-halo'
  return halo
}
