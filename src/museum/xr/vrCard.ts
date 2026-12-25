/** World-space info card for VR: item lookup + canvas rendering, and the list of languages on the same card. */
import * as THREE from 'three'
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import type { SelectionKind } from '../state/store'
import { langsOffered, getLang, languageOf, loc, numberIn, tr, type Lang } from '../i18n'
import { NAMES, airy, brush, cutIn, facesOf, lined, readIn } from '../i18n/paint'

export interface CardInfo {
  kicker: string
  title: string
  facts: [string, string][]
  text: string
}

const f = (label: string, v: string | undefined): [string, string][] => (v && v.trim() ? [[label, v]] : [])

export function cardInfo(kind: SelectionKind, id: string): CardInfo | null {
  const lang = getLang()
  switch (kind) {
    case 'artwork': {
      const a = ARTWORKS.find((x) => x.id === id)
      if (!a) return null
      return {
        kicker: tr('kind.artwork'),
        title: loc(a, 'title', lang) ?? '',
        facts: [...f(tr('info.tradition'), loc(a, 'tradition', lang)), ...f(tr('info.artisan'), loc(a, 'artisan', lang)), ...f(tr('info.region'), loc(a, 'region', lang)), ...f(tr('info.material'), loc(a, 'material', lang)), ...f(tr('info.technique'), loc(a, 'technique', lang))],
        text: [loc(a, 'description', lang), loc(a, 'context', lang)].filter(Boolean).join('\n\n'),
      }
    }
    case 'exhibit': {
      const e = EXHIBITS.find((x) => x.id === id)
      if (!e) return null
      return {
        kicker: tr('kind.exhibit'),
        title: loc(e, 'title', lang) ?? '',
        facts: [...f(tr('info.tradition'), loc(e, 'tradition', lang)), ...f(tr('info.artisan'), loc(e, 'artisan', lang)), ...f(tr('info.region'), loc(e, 'region', lang)), ...f(tr('info.material'), loc(e, 'material', lang)), ...f(tr('info.technique'), loc(e, 'technique', lang))],
        text: loc(e, 'description', lang) ?? '',
      }
    }
    case 'object': {
      const o = SCENE_OBJECTS.find((x) => x.id === id)
      return o ? { kicker: tr('kind.object'), title: loc(o, 'title', lang) ?? '', facts: [], text: loc(o, 'description', lang) ?? '' } : null
    }
    case 'video': {
      const v = VIDEOS.find((x) => x.id === id)
      return v ? { kicker: tr('kind.video'), title: loc(v, 'title', lang) ?? '', facts: [], text: loc(v, 'description', lang) ?? '' } : null
    }
    case 'infographic': {
      const g = INFOGRAPHICS.find((x) => x.id === id)
      if (!g) return null
      const list = loc(g, 'steps', lang)
      const steps = list?.length ? '\n\n' + list.map((s, i) => `${numberIn(lang, i + 1)}. ${s}`).join('\n') : ''
      return { kicker: loc(g, 'kicker', lang) || tr('kind.infographic'), title: loc(g, 'title', lang) ?? '', facts: [], text: (loc(g, 'body', lang) ?? '') + steps }
    }
  }
}

export const CARD_W = 0.62 // metres
export const CARD_H = 0.78
const PX_W = 900
const PX_H = Math.round((PX_W * CARD_H) / CARD_W)

/** The end of the card's last line, as wide as `WIDE` of it, turns it over to the languages. */
const WIDE = 0.42
/** What lies where the ray meets the card: `u` from its left, `v` from its foot, 0..1. */
export const turns = (u: number, v: number, rtl: boolean) => v < 0.1 && (rtl ? u < WIDE : u > 1 - WIDE)
const TOP = 44
/** The language at that place of the list, or null. */
export function tongueAt(u: number, v: number, n: number = langsOffered().length): number | null {
  const rows = Math.ceil(n / 2)
  const r = Math.floor(((1 - v) * PX_H - TOP) / ((PX_H - 2 * TOP) / rows))
  const i = r * 2 + (u > 0.5 ? 1 : 0)
  return r >= 0 && r < rows && i < n ? i : null
}

function sheet(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  canvas.width = PX_W
  canvas.height = PX_H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'rgba(245, 241, 232, 0.97)'
  ctx.beginPath()
  ctx.roundRect(0, 0, PX_W, PX_H, 28)
  ctx.fill()
  ctx.strokeStyle = 'rgba(43, 38, 33, 0.18)'
  ctx.lineWidth = 3
  ctx.stroke()
  return ctx
}
function cardOf(draw: (canvas: HTMLCanvasElement) => void, letters: Promise<unknown>): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  draw(canvas)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  void letters.then(() => {
    draw(canvas)
    t.needsUpdate = true
  })
  return t
}

/** Every language by its own name, with the English one beside it. */
export function drawTongues(): THREE.CanvasTexture {
  const now = getLang(), langs = langsOffered()
  return cardOf(
    (canvas) => {
      const ctx = sheet(canvas)
      ctx.textBaseline = 'middle'
      const h = (PX_H - 2 * TOP) / Math.ceil(langs.length / 2)
      const w = PX_W / 2 - 48
      langs.forEach((l, i) => {
        const x = i % 2 ? PX_W / 2 + 10 : 38
        const y = TOP + Math.floor(i / 2) * h
        const on = l.id === now
        if (on) {
          ctx.strokeStyle = '#8a5a3b'
          ctx.strokeRect(x, y + 4, w, h - 8)
        }
        brush(ctx, l.id)
        ctx.textAlign = 'left'
        ctx.fillStyle = on ? '#8a5a3b' : '#2b2621'
        ctx.font = `500 36px ${NAMES}`
        ctx.fillText(l.native, x + 16, y + h / 2)
        if (l.id === 'en') return
        ctx.direction = 'ltr'
        ctx.textAlign = 'right'
        ctx.fillStyle = '#6f665c'
        ctx.font = `400 24px ${NAMES}`
        ctx.fillText(l.name, x + w - 16, y + h / 2)
      })
    },
    document.fonts.load('500 36px "Cloth Names"', langs.map((l) => l.native).join(' ')).catch(() => []),
  )
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = []
  for (const para of text.split('\n')) {
    if (!para.trim()) {
      out.push('')
      continue
    }
    let line = ''
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line)
        line = word
      } else line = test
    }
    if (line) out.push(line)
  }
  return out
}

export function drawCard(info: CardInfo): THREE.CanvasTexture {
  const lang = getLang()
  return cardOf((canvas) => paintCard(canvas, info, lang), Promise.all([facesOf(lang), document.fonts.load('500 26px "Cloth Names"', languageOf(lang).native).catch(() => [])]))
}

function paintCard(canvas: HTMLCanvasElement, info: CardInfo, lang: Lang) {
  const pad = 56
  const ctx = sheet(canvas)
  const { from, bar, rtl } = brush(ctx, lang)
  const cut = cutIn(lang), read = readIn(lang), x0 = from(pad, PX_W)
  ctx.textAlign = 'start'

  let y = pad + 20
  ctx.fillStyle = '#8a5a3b'
  ctx.font = `600 26px ${read}`
  ctx.fillText(info.kicker.toUpperCase(), x0, y, PX_W - pad * 2)
  y += 64 * airy(lang)
  ctx.fillStyle = '#2b2621'
  ctx.font = `500 58px ${cut}`
  for (const l of wrap(ctx, info.title, PX_W - pad * 2).slice(0, 3)) {
    ctx.fillText(lined(l, lang), x0, y)
    y += 64 * airy(lang)
  }
  y += 8
  ctx.font = `500 26px ${read}`
  for (const [k, v] of info.facts.slice(0, 5)) {
    ctx.fillStyle = '#6f665c'
    ctx.fillText(k, x0, y, 205)
    ctx.fillStyle = '#2b2621'
    const vv = wrap(ctx, v, PX_W - pad * 2 - 220)[0] ?? ''
    ctx.fillText(lined(vv, lang), from(pad + 220, PX_W), y)
    y += 38
  }
  y += 18
  ctx.fillStyle = '#2b2621'
  ctx.font = `400 29px ${read}`
  const lines = wrap(ctx, info.text || '', PX_W - pad * 2)
  const maxLines = Math.floor((PX_H - y - 110) / 42)
  lines.slice(0, maxLines).forEach((l, i) => {
    const last = i === maxLines - 1 && lines.length > maxLines
    ctx.fillText(lined(last ? l.replace(/\s*\S*$/, ' …') : l, lang), x0, y + i * 42)
  })

  // the foot: closing, and the languages
  ctx.fillStyle = 'rgba(43, 38, 33, 0.08)'
  ctx.fillRect(0, PX_H - 84, PX_W, 1.5)
  ctx.fillStyle = '#6f665c'
  ctx.font = `500 24px ${read}`
  ctx.fillText(tr('vr.close'), x0, PX_H - 34, PX_W * (1 - WIDE) - pad - 12)
  if (langsOffered().length < 2) return
  const own = languageOf(lang).native
  ctx.fillStyle = '#8a5a3b'
  ctx.font = `500 26px ${NAMES}`
  ctx.textAlign = 'end'
  ctx.fillText(own, from(PX_W - pad, PX_W), PX_H - 34)
  const r = 11
  const gx = from(PX_W - pad, PX_W) + (rtl ? 1 : -1) * (ctx.measureText(own).width + 26)
  const gy = PX_H - 43
  ctx.strokeStyle = '#8a5a3b'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(gx, gy, r, 0, Math.PI * 2)
  ctx.moveTo(gx - r, gy)
  ctx.lineTo(gx + r, gy)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(gx, gy, r * 0.45, r, 0, 0, Math.PI * 2)
  ctx.stroke()
  bar(PX_W * (1 - WIDE), PX_H - 70, 1.5, 56, PX_W)
}
