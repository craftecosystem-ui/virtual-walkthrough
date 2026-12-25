/**
 * I18N CORE — framework-free, server-safe (used by the museum UI, the pages that are read and the tests).
 *
 *   await loadWords('hi')                                 the words of a language, fetched once
 *   translate('hi', 'map.goTo', { room: 'Gallery A' })   → 'Gallery A पर जाएँ'
 *   loc(artwork, 'title', 'bn')                           → artwork.i18n?.bn?.title, else its translation by the English, else the English
 *
 * English is written in en.ts (the museum), more/ (the pages that are read) and beside the works (config/).
 * A language is one line in languages.ts and words/<language>.json, which scripts/words/take-in.mjs writes:
 *   text   by the keys of en.ts
 *   more   by the keys of more/
 *   works  what stands beside the works and in the tour, by its English: a text a curator has changed has no
 *          translation and stays as written
 * Hindi and Bengali were here first: hi.ts, bn.ts and the `i18n` fields hold what they had, and the file fills the gaps.
 */
import { en, type Dict, type DictKey } from './en'
import { LANGUAGES, languageOf, type AltLang, type Lang, type Language } from './languages'
import { over } from './over'
import { setting } from '../sutradhar/settings'

export type { AltLang, Lang, Language } from './languages'
export { languageOf } from './languages'

export interface Words {
  text: Partial<Dict>
  more: Record<string, string>
  works: Record<string, string>
}

/** The languages a visitor may choose. */
export const LANGS: (Language & { id: Lang; value: Lang; english: string; bcp47: string })[] = LANGUAGES.filter((l) => l.shown).map((l) => ({ ...l, value: l.id, english: l.name, bcp47: l.tag }))
export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.id === v)
export const bcp47 = (lang: Lang) => languageOf(lang).tag
/** Those the curators offer, in their order; all when they named none. */
export const offered = (only: readonly string[]) => (only.length ? only.flatMap((v) => LANGS.filter((l) => l.id === v)) : LANGS)
export const langsOffered = () => offered(setting('languages', 'list'))

const NONE: Words = { text: {}, more: {}, works: {} }
const FIRST: Partial<Record<Lang, () => Promise<Partial<Dict>>>> = { hi: () => import('./hi').then((m) => m.hi), bn: () => import('./bn').then((m) => m.bn) }
const here = new Map<Lang, Words>([['en', NONE]])
const coming = new Map<Lang, Promise<Words>>()

/** The words of a language. Fetched when someone chooses it, and once; a failed fetch may be tried again. */
export function loadWords(lang: Lang): Promise<Words> {
  const has = here.get(lang)
  if (has) return Promise.resolve(has)
  let p = coming.get(lang)
  if (!p) {
    p = Promise.all([import(`./words/${lang as AltLang}.json`) as Promise<{ default: Partial<Words> }>, FIRST[lang]?.()]).then(([file, first]) => {
      const w = over({ ...NONE, text: first ?? {} } as Words, file.default)
      here.set(lang, w)
      return w
    })
    p.catch(() => {}).finally(() => coming.delete(lang))
    coming.set(lang, p)
  }
  return p
}
/** What is here of a language now: empty until loadWords has brought it. */
export const wordsOf = (lang: Lang): Words => here.get(lang) ?? NONE
export const hasWords = (lang: Lang) => here.has(lang)

export type Vars = Record<string, string | number>

/** A number in the figures the language is read in. They are asked for by name: browsers know the figures of every script, but not every language. */
export const numberIn = (lang: Lang, n: number, o?: Intl.NumberFormatOptions) => n.toLocaleString(`en-IN-u-nu-${languageOf(lang).digits}`, o)
const ZERO: Record<string, number> = { beng: 0x9e6, deva: 0x966, mtei: 0xabf0, olck: 0x1c50 }
/** The same for figures inside a text, such as 7:05. */
export const figuresIn = (lang: Lang, s: string) => {
  const z = ZERO[languageOf(lang).digits]
  return z ? s.replace(/\d/g, (d) => String.fromCodePoint(z + +d)) : s
}

/** Fills in `{n}`. Numbers are written the way the language writes them. */
export function format(s: string, vars?: Vars, lang: Lang = 'en') {
  if (!vars) return s
  return s.replace(/\{(\w+)\}/g, (m, k: string) => {
    if (!(k in vars)) return m
    const v = vars[k]
    return typeof v === 'number' ? numberIn(lang, v, { useGrouping: false }) : v
  })
}

export function translate(lang: Lang, key: DictKey, vars?: Vars): string {
  const own = setting('words', key, { lang }) || wordsOf(lang).text[key]
  return own ? format(own, vars, lang) : format(en[key] ?? key, vars)
}

/** A text of more/: `say(lang, pages, 'missing.home')`. */
export const say = <P extends Record<string, string>>(lang: Lang, part: P, key: keyof P & string, vars?: Vars): string => format(wordsOf(lang).more[key] ?? part[key], vars, lang)

/** A text that stands beside a work, by its English. */
export const inWords = (lang: Lang, english: string): string => (lang === 'en' ? english : (wordsOf(lang).works[english] ?? english))

/** A date, in the order and with the months of the language. */
export function dayIn(lang: Lang, d: Date): string {
  const month = `month.${d.getMonth() + 1}` as DictKey
  return translate(lang, 'date.long', { day: d.getDate(), month: translate(lang, month), year: d.getFullYear() })
}

/**
 * Optional per-language content overrides: `{ hi: { title: '…' }, bn: { … } }`.
 * `K` lists the translatable string fields of the item.
 */
export type ContentI18n<K extends string> = Partial<Record<AltLang, Partial<Record<K, string>>>>

/** Localised field of a content item (falls back to the item's English value). */
export function loc<T extends object, K extends keyof T & string>(item: T | null | undefined, field: K, lang: Lang): T[K] | undefined {
  if (!item) return undefined
  const own = item[field]
  if (lang !== 'en') {
    const i18n = (item as { i18n?: Partial<Record<AltLang, Partial<Record<string, unknown>>>> }).i18n
    const v = i18n?.[lang]?.[field]
    if (typeof v === 'string' && v.trim() && v !== own) return v as T[K]
    if (Array.isArray(v) && v.length) return v as T[K]
    if (typeof own === 'string') return inWords(lang, own) as T[K]
    if (Array.isArray(own)) return own.map((s: unknown) => (typeof s === 'string' ? inWords(lang, s) : s)) as T[K]
  }
  return own
}

export type { Dict, DictKey }
