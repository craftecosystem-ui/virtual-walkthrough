/** Text painted on a canvas: signs, plaques, panels, cards. The page's own rules for letters and direction do not reach a canvas that is not in the page. */
import { languageOf, type Lang } from './languages'

/** The letters of each language as in fonts.css (tests/unit/cloth-faces.test.ts holds the two together): one face for headings, one to read. */
export const OWN: Readonly<Record<Exclude<Lang, 'en'>, readonly [cut: string, read: string]>> = {
  as: ['Cloth Beng Cut', 'Cloth Beng'], bn: ['Cloth Beng Cut', 'Cloth Beng'], brx: ['Cloth Deva Cut', 'Cloth Deva'], doi: ['Cloth Deva Cut', 'Cloth Deva'],
  gu: ['Cloth Gujr Cut', 'Cloth Gujr'], hi: ['Cloth Deva Cut', 'Cloth Deva'], kn: ['Cloth Knda Cut', 'Cloth Knda'], kok: ['Cloth Deva Cut', 'Cloth Deva'],
  ks: ['Cloth Nastaliq', 'Cloth Naskh'], mai: ['Cloth Deva Cut', 'Cloth Deva'], ml: ['Cloth Mlym Cut', 'Cloth Mlym'], mni: ['Cloth Mtei', 'Cloth Mtei'],
  mr: ['Cloth Deva Mr Cut', 'Cloth Deva'], ne: ['Cloth Deva Cut', 'Cloth Deva'], or: ['Cloth Orya Cut', 'Cloth Orya'], pa: ['Cloth Guru Cut', 'Cloth Guru'],
  sa: ['Cloth Deva Sa Cut', 'Cloth Deva'], sat: ['Cloth Olck', 'Cloth Olck'], sd: ['Cloth Sindhi Cut', 'Cloth Naskh'], ta: ['Cloth Taml Cut', 'Cloth Taml'],
  te: ['Cloth Telu Cut', 'Cloth Telu'], ur: ['Cloth Nastaliq', 'Cloth Naskh'],
}
const own = (lang: Lang, i: 0 | 1) => (lang === 'en' ? '' : `"${OWN[lang][i]}", `)
/** The family of the headings, and the one to read, for `ctx.font`. */
export const cutIn = (lang: Lang) => `"Cormorant Garamond", "Cormorant", ${own(lang, 0)}"Iowan Old Style", Georgia, serif`
export const readIn = (lang: Lang) => `Inter, ${own(lang, 1)}"Helvetica Neue", Helvetica, Arial, sans-serif`
/** Every language by its own name (the menu in the headset). */
export const NAMES = 'Inter, "Cloth Names", sans-serif'

const here = new Set<Lang>()
const asked = new Map<Lang, Promise<void>>()
/** The letters of a language are here (or have not come in time). The language's own name stands for its script: each face is one file. */
export function facesOf(lang: Lang): Promise<void> {
  let p = asked.get(lang)
  if (p) return p
  if (lang === 'en' || typeof document === 'undefined' || !document.fonts) p = Promise.resolve()
  else {
    const all = [400, 500, 600].flatMap((w) => OWN[lang].map((f) => document.fonts.load(`${w} 32px "${f}"`, languageOf(lang).native)))
    p = Promise.race([Promise.allSettled(all).then((r) => void (r.every((x) => x.status === 'fulfilled') ? here.add(lang) : asked.delete(lang))), new Promise<void>((r) => setTimeout(r, 20_000))])
  }
  asked.set(lang, p)
  return p
}
/** Paints at once, and once more when the letters of the language have come. */
export function paint(lang: Lang, draw: () => void) {
  draw()
  if (lang !== 'en' && !here.has(lang)) void facesOf(lang).then(draw)
}

const tongues = new WeakMap<CanvasRenderingContext2D, Lang>()
export interface Brush { rtl: boolean; /** where a line begins that stands `x` from the starting edge of a sheet `w` wide */ from: (x: number, w: number) => number; /** a bar that begins there */ bar: (x: number, y: number, long: number, thick: number, w: number) => void }
/** Call it after the canvas has its size, which resets everything. Text aligned `start` and `end` then runs the right way. */
export function brush(g: CanvasRenderingContext2D, lang: Lang): Brush {
  const l = languageOf(lang), rtl = l.dir === 'rtl'
  tongues.set(g, lang)
  g.direction = l.dir
  if ('lang' in g) (g as { lang: string }).lang = l.tag
  return { rtl, from: (x, w) => (rtl ? w - x : x), bar: (x, y, long, thick, w) => g.fillRect(rtl ? w - x - long : x, y, long, thick) }
}
/** Letters set apart, in English only: other scripts are joined, or hang from one line. */
export function space(g: CanvasRenderingContext2D, px: number) {
  if ('letterSpacing' in g) (g as { letterSpacing: string }).letterSpacing = `${(tongues.get(g) ?? 'en') === 'en' ? px.toFixed(2) : 0}px`
}
/** Nastaliq hangs far below and stands far above its line. How much more a line of headings needs, for a language set in it. */
export const airy = (lang: Lang) => (lang === 'ur' || lang === 'ks' ? 1.55 : lang === 'en' ? 1 : 1.18)
/** A name in Latin letters inside a line that runs from right to left keeps its own order. */
export const apart = (s: string) => `\u2068${s}\u2069`
/** A line that has none of the letters of a language written from the right is English still, and reads as English. */
export const lined = (s: string, lang: Lang) => (languageOf(lang).dir === 'rtl' && /[a-z]/i.test(s) && !/[\u0600-\u06ff]/.test(s) ? apart(s) : s)
/** Sets `text` around the middle of its letters, as large as `px` and no larger than its room: scripts hang and rise by very different heights. */
export function middled(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, font: (px: number) => string, wide: number, high: number) {
  let m: TextMetrics
  do {
    g.font = font(px)
    m = g.measureText(text)
  } while ((m.width > wide || m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > high) && (px *= 0.94) > 8)
  g.fillText(text, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
}
