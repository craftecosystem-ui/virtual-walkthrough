/**
 * Canvas textures for wayfinding signage and trail medallions.
 *
 *  - Plaques: light lettering on wood brown, as on the labels of the works (room name in the visitor's
 *    language; the English name beneath when another language is chosen).
 *  - Totems: brass lettering on a deep walnut-ink face, one line per destination with an
 *    arrow drawn RELATIVE to the viewer (from the sign's facing and the world direction).
 *  - Medallions: a brass disc with the motif chased into it (map + bump).
 */
import * as THREE from 'three'
import { compassVec, type Compass, type SignLine } from '../config/amenities'
import type { MotifId } from '../config/exhibits'
import { drawMotif, hashString, mulberry32 } from '../exhibits/motifs'
import { zoneName } from '../i18n/content'
import { translate, type Lang } from '../i18n/core'
import { airy, brush, cutIn, readIn, space } from '../i18n/paint'
import { CARD, ensureWallFonts, WOOD } from '../materials/wallGraphics'
import { signRows } from './signLines'

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return { cv, ctx: cv.getContext('2d')! }
}

function finish(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

/** Shrink a font size until `text` fits `maxW`. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, px: number, family: string, maxW: number) {
  let s = px
  for (let i = 0; i < 12; i++) {
    ctx.font = `${weight} ${s}px ${family}`
    if (ctx.measureText(text).width <= maxW) break
    s *= 0.92
  }
  return s
}

/** The names of a sign, all in one size (signLines.ts), and how far two lines of one name stand apart. */
function rowsOf(ctx: CanvasRenderingContext2D, lines: SignLine[], lang: Lang, px: number, family: string, room: number) {
  ctx.font = `500 100px ${family}`
  const names = lines.map((l) => ({ full: zoneName(l.zone, lang), short: zoneName(l.zone, lang, true) }))
  return signRows(names, (s) => ctx.measureText(s).width / 100, room, px)
}
const leading = (lang: Lang) => 1.1 * airy(lang)

/** Relative arrow angle (radians, 0 = straight ahead / up, +π/2 = right) for a destination seen from a sign. */
export function arrowAngle(facing: Compass, dir: Compass) {
  const [nx, nz] = compassVec(facing)
  const fx = -nx
  const fz = -nz // viewer looks into the sign
  const rx = -fz
  const rz = fx // viewer's right
  const [dx, dz] = compassVec(dir)
  return Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz)
}

function arrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, angle: number, color: string) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = s * 0.11
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, s * 0.42)
  ctx.lineTo(0, -s * 0.2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0, -s * 0.46)
  ctx.lineTo(s * 0.26, -s * 0.12)
  ctx.lineTo(-s * 0.26, -s * 0.12)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** Plaque (w × h m): light name on wood brown. A pale card was lost on the pale wall. */
export async function plaqueTexture(line: SignLine, lang: Lang, w: number, h: number): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  const SERIF = cutIn(lang), SANS = readIn(lang)
  const s = 1200
  const { cv, ctx } = canvas(Math.round(w * s), Math.round(h * s))
  const W = cv.width
  const H = cv.height
  ctx.fillStyle = WOOD
  ctx.fillRect(0, 0, W, H)
  const r = mulberry32(hashString(line.zone))
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(255,230,190,${r() * 0.05})`
    ctx.fillRect(r() * W, r() * H, 2, 2)
  }
  const en = lang === 'en' ? '' : zoneName(line.zone, 'en')
  const { from, bar } = brush(ctx, lang)
  ctx.textAlign = 'start'
  ctx.textBaseline = 'alphabetic'
  const pad = W * 0.1
  // brass rule + name
  ctx.fillStyle = '#d2ae6a'
  bar(pad, H * (lang === 'en' ? 0.22 : 0.14), W * 0.12, Math.max(2, H * 0.018), W)
  const [{ lines, size }] = rowsOf(ctx, [line], lang, (H * 0.3) / airy(lang), SERIF, W - pad * 2)
  const gap = size * leading(lang)
  ctx.fillStyle = CARD
  ctx.font = `500 ${size}px ${SERIF}`
  const base = (en ? H * 0.58 : H * 0.66) - (lines.length > 1 ? gap * 0.75 : 0)
  lines.forEach((l, i) => ctx.fillText(l, from(pad, W), base + i * gap))
  if (en) {
    const es = fit(ctx, en.toUpperCase(), 500, H * 0.1, SANS, W - pad * 2)
    ctx.font = `500 ${es}px ${SANS}`
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(es * 0.18).toFixed(2)}px`
    ctx.fillStyle = '#eadfcb'
    ctx.fillText(en.toUpperCase(), from(pad, W), H * (lines.length > 1 ? 0.9 : 0.86))
  }
  return finish(cv)
}

/** Totem face (w × h m): walnut-ink ground, brass kicker + destination lines with relative arrows. */
export async function totemTexture(lines: SignLine[], facing: Compass, lang: Lang, w: number, h: number): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  const SERIF = cutIn(lang), SANS = readIn(lang)
  const s = 700
  const { cv, ctx } = canvas(Math.round(w * s), Math.round(h * s))
  const W = cv.width
  const H = cv.height
  ctx.fillStyle = '#2a2420'
  ctx.fillRect(0, 0, W, H)
  const r = mulberry32(7)
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = `rgba(255,230,190,${r() * 0.025})`
    ctx.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 8)
  }
  const brass = '#d2ae6a'
  const pad = W * 0.12
  ctx.fillStyle = brass
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'start'
  const { from, bar } = brush(ctx, lang)
  const kick = translate(lang, 'sign.wayfinding').toUpperCase()
  ctx.font = `500 ${W * 0.06}px ${SANS}`
  space(ctx, W * 0.06 * 0.3)
  ctx.fillText(kick, from(pad, W), H * 0.08, W - pad * 1.6)
  space(ctx, 0)
  bar(pad, H * 0.1, W * 0.16, Math.max(2, W * 0.008), W)
  const top = H * 0.16
  const rowH = Math.min(H * 0.13, (H * 0.8) / Math.max(1, lines.length))
  const aS = rowH * 0.46
  const tx = pad + aS * 1.35
  const rows = rowsOf(ctx, lines, lang, (rowH * 0.34) / airy(lang), SERIF, W - tx - pad * 0.6)
  lines.forEach((ln, i) => {
    const y = top + rowH * (i + 0.5)
    if (ln.dir) arrow(ctx, from(pad + aS * 0.5, W), y - aS * 0.05, aS, arrowAngle(facing, ln.dir), brass)
    const { lines: words, size } = rows[i]
    const gap = size * leading(lang)
    const alone = words.length === 1
    // two lines stand around the middle of the row, one a little above its English
    const first = y + size * (lang === 'en' && !alone ? 0.3 : 0.1) - (alone ? 0 : gap * (lang === 'en' ? 0.5 : 0.75))
    const last = first + (words.length - 1) * gap
    ctx.fillStyle = '#efe3c8'
    ctx.font = `500 ${size}px ${SERIF}`
    words.forEach((w, j) => ctx.fillText(w, from(tx, W), first + j * gap))
    if (lang !== 'en') {
      const en = zoneName(ln.zone, 'en')
      const es = fit(ctx, en, 400, rowH * 0.15, SANS, W - tx - pad * 0.6)
      ctx.font = `400 ${es}px ${SANS}`
      ctx.fillStyle = 'rgba(239,227,200,0.62)'
      ctx.fillText(en, from(tx, W), last + es * (airy(lang) > 1.5 ? 2.3 : 1.7))
    }
    // hairline between rows
    ctx.fillStyle = 'rgba(210,174,106,0.22)'
    if (i < lines.length - 1) ctx.fillRect(pad, top + rowH * (i + 1), W - pad * 2, Math.max(1, W * 0.003))
  })
  return finish(cv)
}

const medallionCache = new Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>()

/** Brass disc face with the motif chased in (ink-dark recess) — map + bump. */
export function medallionTextures(motif: MotifId, ink: string) {
  const key = `${motif}|${ink}`
  const hit = medallionCache.get(key)
  if (hit) return hit
  const S = 256
  const a = canvas(S, S)
  const g = a.ctx.createRadialGradient(S * 0.4, S * 0.35, S * 0.05, S / 2, S / 2, S * 0.55)
  g.addColorStop(0, '#e8cc8a')
  g.addColorStop(1, '#a47a3a')
  a.ctx.fillStyle = g
  a.ctx.fillRect(0, 0, S, S)
  a.ctx.strokeStyle = 'rgba(80,55,20,0.6)'
  a.ctx.lineWidth = 6
  a.ctx.beginPath()
  a.ctx.arc(S / 2, S / 2, S * 0.44, 0, Math.PI * 2)
  a.ctx.stroke()
  drawMotif(a.ctx, motif, S / 2, S / 2, S * 0.62, ink, { alpha: 0.95 })
  const b = canvas(S, S)
  b.ctx.fillStyle = '#ffffff'
  b.ctx.fillRect(0, 0, S, S)
  b.ctx.strokeStyle = '#555'
  b.ctx.lineWidth = 6
  b.ctx.beginPath()
  b.ctx.arc(S / 2, S / 2, S * 0.44, 0, Math.PI * 2)
  b.ctx.stroke()
  drawMotif(b.ctx, motif, S / 2, S / 2, S * 0.62, '#000000')
  const map = new THREE.CanvasTexture(a.cv)
  map.colorSpace = THREE.SRGBColorSpace
  const bump = new THREE.CanvasTexture(b.cv)
  const out = { map, bump }
  medallionCache.set(key, out)
  return out
}
