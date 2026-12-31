/**
 * Canvas textures for procedural models (generated once, cached, ≤ ~1 Mpx each).
 * Printed cloth uses the shared motif library so tables, swatches and blocks agree.
 */
import * as THREE from 'three'
import type { MotifId } from '../config/exhibits'
import { hashString, mulberry32 } from '../exhibits/motifs'
import { copyOnto, painted, paintedOnto } from '../materials/paintings'
import { cutAt } from '../sutradhar/focus'
import { pictured } from '../utils/again'
import { BLOCK_ATLAS, BLOCK_CELL, CARVE_PX, clothSize, SHEET_PX, type PrintedClothOpts } from './clothPainting'

export { BLOCK_ATLAS, type PrintedClothOpts }

const cache = new Map<string, THREE.Texture>()

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return { cv, ctx: cv.getContext('2d')! }
}

function finish(cv: HTMLCanvasElement, srgb = true, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  const hit = cache.get(key)
  if (hit) return hit as T
  const t = make()
  cache.set(key, t)
  return t
}

/* ------------------------------------------------------------------ */
/* Printing table cloth                                                */
/* ------------------------------------------------------------------ */

/**
 * A length of cotton being printed: a half-drop repeat marching along the cloth,
 * border lines along both selvedges, the working edge left ragged (some cells of the
 * last column still unprinted) and a faint chalk registration line beyond it.
 */
export function printedClothTexture(o: PrintedClothOpts): THREE.CanvasTexture {
  const key = `cloth|${o.motif}|${o.ink}|${o.length}|${o.sections.join(',')}|${o.printed}`
  return cached(key, () => {
    const [W, H] = clothSize(o)
    const t = finish(canvas(W, H).cv)
    paintedOnto('cloth', [o, key], [t])
    return t
  })
}

/* ------------------------------------------------------------------ */
/* Carved block faces (atlas, for instanced blocks)                    */
/* ------------------------------------------------------------------ */

/**
 * 4×2 atlas of carved block faces (256 px cells): colour map shows ink-stained relief on a
 * darker carved-away floor; `bump` is the matching height field. Cell 7 is plain wood
 * (used for the block's sides via a UV strip).
 */
export function blockFaceAtlas(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const map = cached('blockAtlas', () => {
    const [W, H] = [BLOCK_CELL * BLOCK_ATLAS.cols, BLOCK_CELL * BLOCK_ATLAS.rows]
    const t = finish(canvas(W, H).cv)
    const bump = finish(canvas(W, H).cv, false)
    paintedOnto('blocks', [], [t, bump])
    cache.set('blockAtlasBump', bump)
    return t
  })
  return { map, bump: cache.get('blockAtlasBump') as THREE.CanvasTexture }
}

/* ------------------------------------------------------------------ */
/* Carving bench: design traced onto a fresh block, part-carved         */
/* ------------------------------------------------------------------ */

export function carvingFaceTexture(motif: MotifId): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const key = `carve|${motif}`
  const map = cached(key, () => {
    const t = finish(canvas(CARVE_PX, CARVE_PX).cv)
    const bump = finish(canvas(CARVE_PX, CARVE_PX).cv, false)
    paintedOnto('carving', [motif, key], [t, bump])
    cache.set(key + '|bump', bump)
    return t
  })
  return { map, bump: cache.get(key + '|bump') as THREE.CanvasTexture }
}

/** A design sheet (tracing paper) with the motif drawn in pencil. */
export function designSheetTexture(motif: MotifId): THREE.CanvasTexture {
  return cached(`sheet|${motif}`, () => {
    const t = finish(canvas(...SHEET_PX).cv)
    paintedOnto('sheet', [motif], [t])
    return t
  })
}

/* ------------------------------------------------------------------ */
/* Foliage                                                             */
/* ------------------------------------------------------------------ */

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, ang: number, col: string, vein: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(wid, -len * 0.25, wid * 0.8, -len * 0.75, 0, -len)
  ctx.bezierCurveTo(-wid * 0.8, -len * 0.75, -wid, -len * 0.25, 0, 0)
  ctx.fill()
  ctx.strokeStyle = vein
  ctx.lineWidth = Math.max(0.8, wid * 0.08)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -len * 0.92)
  ctx.stroke()
  ctx.restore()
}

/**
 * Leaf-cluster card (alpha): a twig with a spray of leaves, drawn bottom-centre up.
 * `kind` tunes leaf size/shape: 'tree' small ovate, 'shrub' broader, 'strap' long blades.
 */
export function leafClusterTexture(kind: 'tree' | 'shrub' | 'strap'): THREE.CanvasTexture {
  return cached(`leaf|${kind}`, () => {
    const S = 512
    const { cv, ctx } = canvas(S, S)
    const r = mulberry32(kind === 'tree' ? 3 : kind === 'shrub' ? 9 : 21)
    const greens = kind === 'strap' ? ['#4f6a34', '#5d7a3c', '#43602f', '#6b8646'] : ['#56733a', '#46632f', '#688844', '#3d5a2c', '#7a9450']
    if (kind === 'strap') {
      for (let i = 0; i < 16; i++) {
        const a = (r() - 0.5) * 1.3
        leaf(ctx, S / 2 + (r() - 0.5) * 40, S, S * (0.55 + r() * 0.4), S * 0.035 + r() * 8, a, greens[i % greens.length], 'rgba(220,235,190,0.35)')
      }
    } else {
      // twig
      ctx.strokeStyle = '#5a4634'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(S / 2, S)
      ctx.quadraticCurveTo(S * 0.47, S * 0.55, S * 0.52, S * 0.12)
      ctx.stroke()
      const n = kind === 'tree' ? 34 : 22
      for (let i = 0; i < n; i++) {
        const t = r()
        const px = S * 0.5 + (r() - 0.5) * S * 0.62 * (0.4 + t)
        const py = S * (0.92 - t * 0.8)
        const len = kind === 'tree' ? S * (0.13 + r() * 0.08) : S * (0.2 + r() * 0.12)
        const wid = len * (kind === 'tree' ? 0.34 : 0.45)
        const shade = greens[Math.floor(r() * greens.length)]
        leaf(ctx, px, py, len, wid, (px - S / 2) / S * 2.2 + (r() - 0.5) * 0.9, shade, 'rgba(210,225,170,0.35)')
      }
    }
    const t = finish(cv)
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return t
  })
}

/** Blossom card (alpha): a few small five-petal flowers, near-white so instanceColor tints them. */
export function flowerTexture(): THREE.CanvasTexture {
  return cached('flower', () => {
    const S = 256
    const { cv, ctx } = canvas(S, S)
    const r = mulberry32(12)
    const flowers = [
      [S * 0.5, S * 0.3, 44],
      [S * 0.26, S * 0.52, 34],
      [S * 0.72, S * 0.56, 36],
      [S * 0.45, S * 0.74, 28],
    ]
    for (const [x, y, rad] of flowers) {
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2 + r()
        ctx.fillStyle = p % 2 ? '#f6efe4' : '#ffffff'
        ctx.beginPath()
        ctx.ellipse(x + Math.cos(a) * rad * 0.5, y + Math.sin(a) * rad * 0.5, rad * 0.5, rad * 0.3, a, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#e0b040'
      ctx.beginPath()
      ctx.arc(x, y, rad * 0.22, 0, Math.PI * 2)
      ctx.fill()
    }
    return finish(cv)
  })
}

/* ------------------------------------------------------------------ */
/* Image atlas (drying cloths)                                         */
/* ------------------------------------------------------------------ */

const imgCache = new Map<string, Promise<HTMLImageElement | null>>()
export function loadImage(url: string) {
  let p = imgCache.get(url)
  if (!p) {
    p = pictured(url).catch(() => null)
    imgCache.set(url, p)
  }
  return p
}

const atlasCache = new Map<string, Promise<THREE.CanvasTexture>>()

/**
 * Packs images side by side into one texture (cell i spans u ∈ [i/n, (i+1)/n]), each
 * cropped to the cell aspect (in the middle, or where the curators want it) and laid on a cotton ground. Missing images become
 * plain undyed cotton. Max 2048 px wide × `maxH` tall.
 */
export function imageAtlas(urls: string[], cellAspect: number, maxH = 1024): Promise<THREE.CanvasTexture> {
  const key = `${urls.join('|')}|${cellAspect.toFixed(3)}|${maxH}`
  let p = atlasCache.get(key)
  if (!p) {
    const n = Math.max(1, urls.length)
    const cellH = Math.min(maxH, Math.round(2048 / n / cellAspect))
    const cellW = Math.round(cellH * cellAspect)
    const { cv, ctx } = canvas(cellW * n, cellH)
    const ground = painted('ground', [cv.width, cv.height, key], ({ pictures }) => copyOnto(cv, pictures[0]))
    p = Promise.all([...urls.map(loadImage), ground]).then((all) => {
      const imgs = all.slice(0, -1) as (HTMLImageElement | null)[]
      imgs.forEach((img, i) => {
        if (!img) return
        const ia = img.naturalWidth / img.naturalHeight
        let sw = img.naturalWidth
        let sh = img.naturalHeight
        if (ia > cellAspect) sw = sh * cellAspect
        else sh = sw / cellAspect
        ctx.globalCompositeOperation = 'multiply'
        const [left, top] = cutAt(urls[i])
        ctx.drawImage(img, (img.naturalWidth - sw) * left, (img.naturalHeight - sh) * top, sw, sh, i * cellW, 0, cellW, cellH)
        ctx.globalCompositeOperation = 'source-over'
      })
      const t = finish(cv)
      t.generateMipmaps = true
      return t
    })
    atlasCache.set(key, p)
  }
  return p
}

/** Single image texture (tall banner, ~1 Mpx) with cotton fallback. */
export function imageTexture(url: string, aspect: number): Promise<THREE.CanvasTexture> {
  return imageAtlas([url], aspect, Math.round(Math.sqrt(1_048_576 / Math.max(0.05, aspect))))
}

/* ------------------------------------------------------------------ */
/* Tileable wood grain (furniture)                                     */
/* ------------------------------------------------------------------ */

export const WOOD_TILE: [number, number] = [0.3, 1.2]

/**
 * Seamlessly tiling plain-sawn wood albedo (grain along V). One tile covers
 * WOOD_TILE metres, so with metre UVs the texture carries `repeat = 1 / WOOD_TILE`.
 * `tone`: base colour; figure and pores are derived from it.
 */
export function woodTexture(tone: string, seed = 1): THREE.CanvasTexture {
  return cached(`wood|${tone}|${seed}`, () => {
    const W = 256
    const H = 1024
    const { cv, ctx } = canvas(W, H)
    const r = mulberry32(seed * 7919 + hashString(tone))
    const base = new THREE.Color(tone)
    const hsl = { h: 0, s: 0, l: 0 }
    base.getHSL(hsl)
    const col = (dl: number, ds = 0, a = 1) => {
      const c = new THREE.Color().setHSL(hsl.h + (r() - 0.5) * 0.01, Math.max(0, Math.min(1, hsl.s + ds)), Math.max(0, Math.min(1, hsl.l + dl)))
      return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`
    }
    ctx.fillStyle = col(0)
    ctx.fillRect(0, 0, W, H)
    // broad tonal bands (heartwood / sapwood variation), tile-safe in u
    for (let i = 0; i < 7; i++) {
      const x = r() * W
      const w = 20 + r() * 70
      const g = ctx.createLinearGradient(x - w, 0, x + w, 0)
      g.addColorStop(0, col(0, 0, 0))
      g.addColorStop(0.5, col((r() - 0.5) * 0.12, 0, 0.5))
      g.addColorStop(1, col(0, 0, 0))
      for (const dx of [-W, 0, W]) {
        ctx.save()
        ctx.translate(dx, 0)
        ctx.fillStyle = g
        ctx.fillRect(x - w, 0, 2 * w, H)
        ctx.restore()
      }
    }
    // growth rings: wavy lines along v with integer periods so they tile in v
    const lines = 46
    for (let i = 0; i < lines; i++) {
      const x0 = (i / lines) * W + (r() - 0.5) * 4
      const k1 = 1 + Math.floor(r() * 2)
      const k2 = 3 + Math.floor(r() * 3)
      const a1 = 3 + r() * 6
      const a2 = 0.8 + r() * 1.6
      const p1 = r() * 6.28
      const p2 = r() * 6.28
      const dark = r() < 0.7
      ctx.strokeStyle = dark ? col(-0.1 - r() * 0.08, 0.04, 0.35 + r() * 0.35) : col(0.06, -0.02, 0.25)
      ctx.lineWidth = dark ? 0.8 + r() * 2.2 : 1 + r() * 2
      for (const dx of [-W, 0, W]) {
        ctx.beginPath()
        for (let y = 0; y <= H; y += 8) {
          const t = (y / H) * Math.PI * 2
          const x = x0 + dx + Math.sin(t * k1 + p1) * a1 + Math.sin(t * k2 + p2) * a2
          if (y === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }
    // pores / fine flecks
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = col(-0.16, 0, 0.12 + r() * 0.25)
      ctx.fillRect(r() * W, r() * H, 0.7, 1.5 + r() * 4)
    }
    const t = finish(cv, true, true)
    t.repeat.set(1 / WOOD_TILE[0], 1 / WOOD_TILE[1])
    return t
  })
}
