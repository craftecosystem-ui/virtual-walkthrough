/**
 * Canvas textures for the shop / library / credits models (generated once, cached).
 *
 *  - printAtlas()        8 printed-cloth swatches (placeholder motifs) for folded stacks,
 *                        cushions and stoles; `cellUV` remaps a part's UVs into one cell.
 *  - spineTexture()      neutral book-spine banding (tinted per instance) — no lettering.
 *  - sampleBookSpread()  the open pattern book: two pages of printed swatches.
 *  - resourceBoardTexture(), creditsTexture()  typography (async: waits for the web fonts).
 */
import * as THREE from 'three'
import { hashString, mulberry32 } from '../exhibits/motifs'
import { translate, type Lang } from '../i18n/core'
import { brush, cutIn, lined, readIn, space } from '../i18n/paint'
import { ensureWallFonts } from '../materials/wallGraphics'
import { paintedOnto } from '../materials/paintings'
import { pictured } from '../utils/again'
import { ATLAS_CELL, ATLAS_COLS, ATLAS_ROWS, BOOK_PX, PRINT_CELLS } from './clothPainting'

export { ATLAS_COLS, ATLAS_ROWS, PRINT_CELLS }

const cache = new Map<string, THREE.Texture>()

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return { cv, ctx: cv.getContext('2d')! }
}

function finish(cv: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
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
/* Printed cloth atlas                                                 */
/* ------------------------------------------------------------------ */

export function printAtlas(): THREE.CanvasTexture {
  return cached('amenity-print-atlas', () => {
    const t = finish(canvas(ATLAS_CELL * ATLAS_COLS, ATLAS_CELL * ATLAS_ROWS).cv)
    t.generateMipmaps = true
    paintedOnto('prints', [], [t])
    return t
  })
}

/** Remap a geometry's 0..1 UVs into atlas cell `i` (with a small inset). Mutates and returns `geo`. */
export function cellUV(geo: THREE.BufferGeometry, i: number, inset = 0.02): THREE.BufferGeometry {
  const cell = ((i % PRINT_CELLS.length) + PRINT_CELLS.length) % PRINT_CELLS.length
  const u0 = (cell % ATLAS_COLS) / ATLAS_COLS
  const v1 = 1 - Math.floor(cell / ATLAS_COLS) / ATLAS_ROWS
  const du = 1 / ATLAS_COLS
  const dv = 1 / ATLAS_ROWS
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined
  if (!uv) return geo
  for (let k = 0; k < uv.count; k++) {
    const u = Math.min(1, Math.max(0, uv.getX(k)))
    const v = Math.min(1, Math.max(0, uv.getY(k)))
    uv.setXY(k, u0 + (inset + u * (1 - 2 * inset)) * du, v1 - dv + (inset + v * (1 - 2 * inset)) * dv)
  }
  uv.needsUpdate = true
  return geo
}

let printMat: THREE.MeshStandardMaterial | null = null
/** Shared printed-cloth material (atlas map). */
export function printMaterial(): THREE.MeshStandardMaterial {
  if (!printMat) printMat = new THREE.MeshStandardMaterial({ name: 'amenityPrint', map: printAtlas(), roughness: 0.96, metalness: 0, envMapIntensity: 0.5 })
  return printMat
}

/* ------------------------------------------------------------------ */
/* Books                                                               */
/* ------------------------------------------------------------------ */

/** Neutral spine banding (white = instance colour): cloth grain, two tooled bands near each end. */
export function spineTexture(): THREE.CanvasTexture {
  return cached('amenity-spine', () => {
    const W = 64
    const H = 256
    const { cv, ctx } = canvas(W, H)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    const r = mulberry32(77)
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = `rgba(0,0,0,${r() * 0.06})`
      ctx.fillRect(r() * W, r() * H, 1 + r() * 2, 1)
    }
    ctx.fillStyle = 'rgba(40,30,20,0.35)'
    for (const y of [16, 26, H - 30, H - 20]) ctx.fillRect(0, y, W, 3)
    // a pale "label" panel with no lettering
    ctx.fillStyle = 'rgba(255,248,230,0.35)'
    ctx.fillRect(W * 0.18, H * 0.28, W * 0.64, H * 0.16)
    // subtle rounded-spine shading
    const g = ctx.createLinearGradient(0, 0, W, 0)
    g.addColorStop(0, 'rgba(0,0,0,0.25)')
    g.addColorStop(0.5, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.25)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    return finish(cv)
  })
}

/* ------------------------------------------------------------------ */
/* Pattern book spread                                                 */
/* ------------------------------------------------------------------ */

export function sampleBookSpread(seed = 1): THREE.CanvasTexture {
  return cached(`amenity-spread|${seed}`, () => {
    const t = finish(canvas(...BOOK_PX).cv)
    paintedOnto('book', [seed], [t])
    return t
  })
}

/* ------------------------------------------------------------------ */
/* Typography                                                          */
/* ------------------------------------------------------------------ */

const spacing = (ctx: CanvasRenderingContext2D, em: number, px: number) => space(ctx, em * px)

/** Framed Resources board (0.9 × 1.25 m by default), dark-on-plaster lettering. */
export async function resourceBoardTexture(items: { label: string; note?: string }[], lang: Lang, w = 0.9, h = 1.25): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  const SERIF = cutIn(lang), SANS = readIn(lang)
  const s = 900 / w
  const { cv, ctx } = canvas(Math.round(w * s), Math.round(h * s))
  const W = cv.width
  const H = cv.height
  ctx.fillStyle = '#f3eee4'
  ctx.fillRect(0, 0, W, H)
  const m = (v: number) => v * s
  const { from, bar } = brush(ctx, lang)
  const L = m(0.09)
  const x0 = from(L, W)
  ctx.fillStyle = '#8a4a33'
  ctx.font = `500 ${m(0.024)}px ${SANS}`
  spacing(ctx, 0.3, m(0.024))
  ctx.fillText(translate(lang, 'board.kicker'), x0, m(0.14))
  ctx.fillStyle = '#2e2a26'
  ctx.font = `400 ${m(0.1)}px ${SERIF}`
  spacing(ctx, 0, m(0.1))
  ctx.fillText(translate(lang, 'board.title'), from(L - m(0.004), W), m(0.25), W - 1.6 * L)
  ctx.fillStyle = '#8a4a33'
  bar(L, m(lang === 'ur' || lang === 'ks' ? 0.33 : 0.29), m(0.12), Math.max(2, m(0.003)), W)
  let y = m(0.4)
  for (const it of items) {
    ctx.fillStyle = '#2e2a26'
    ctx.font = `500 ${m(0.036)}px ${SANS}`
    ctx.fillText(lined(it.label, lang), x0, y)
    if (it.note) {
      ctx.fillStyle = 'rgba(46,42,38,0.7)'
      ctx.font = `400 ${m(0.024)}px ${SANS}`
      // wrap the note
      const words = it.note.split(/\s+/)
      let line = ''
      let yy = y + m(0.045)
      for (const wd of words) {
        const t = line ? `${line} ${wd}` : wd
        if (ctx.measureText(t).width > W - 2 * L && line) {
          ctx.fillText(lined(line, lang), x0, yy)
          yy += m(0.034)
          line = wd
        } else line = t
      }
      if (line) ctx.fillText(lined(line, lang), x0, yy)
      y = yy + m(0.095)
    } else y += m(0.1)
  }
  ctx.fillStyle = 'rgba(46,42,38,0.55)'
  ctx.font = `400 ${m(0.022)}px ${SANS}`
  ctx.fillText(translate(lang, 'board.select'), x0, H - m(0.08), W - 2 * L)
  const t = finish(cv)
  return t
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return pictured(src).catch(() => null)
}

/**
 * Credits panel: brass-coloured kicker, fillet, the partner logo (PNG or SVG — SVGs are
 * rasterised at the panel's full resolution) on a pale limestone ground.
 */
export async function creditsTexture(kicker: string, logo: string, w: number, h: number, lang: Lang): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  const s = Math.min(1100, 4096 / Math.max(w, h))
  const { cv, ctx } = canvas(Math.round(w * s), Math.round(h * s))
  const W = cv.width
  const H = cv.height
  const m = (v: number) => v * s
  // limestone ground with a faint tonal wash
  ctx.fillStyle = '#efe9dd'
  ctx.fillRect(0, 0, W, H)
  const r = mulberry32(hashString(kicker))
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(${120 + r() * 40},${100 + r() * 30},${70 + r() * 20},${r() * 0.05})`
    ctx.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3)
  }
  // kicker (letter-spaced small caps, bronze)
  ctx.fillStyle = '#5e4320'
  ctx.textAlign = 'center'
  brush(ctx, lang)
  ctx.font = `600 ${m(0.064)}px ${readIn(lang)}`
  spacing(ctx, 0.3, m(0.064))
  ctx.fillText(kicker.toUpperCase(), W / 2 + m(0.01), m(0.19), W * 0.9)
  spacing(ctx, 0, m(0.064))
  ctx.fillStyle = '#9a7434'
  ctx.fillRect(W / 2 - m(0.11), m(0.245), m(0.22), Math.max(2, m(0.005)))
  // logo, fitted in the lower box
  const img = await loadImage(logo)
  if (img) {
    const bw = w * 0.74
    const bh = h - 0.46
    const iw = img.naturalWidth || img.width || 1
    const ih = img.naturalHeight || img.height || 1
    const k = Math.min(bw / iw, bh / ih)
    const dw = iw * k
    const dh = ih * k
    ctx.drawImage(img, W / 2 - m(dw) / 2, m(0.33) + (m(bh) - m(dh)) / 2, m(dw), m(dh))
  }
  const t = finish(cv)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}
