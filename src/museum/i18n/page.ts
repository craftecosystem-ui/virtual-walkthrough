/** The language of a page that is read and not walked: the address says it, `?lang=hi`, and every link on the page passes it on. For the server. */
import type { Metadata } from 'next'
import { isLang, languageOf, LANGS, loadWords, say, translate, type DictKey, type Lang, type Vars } from './core'
import { linkIn } from './link'

export type Search = Promise<Record<string, string | string[] | undefined>>
export interface Spoken {
  lang: Lang
  /** For the `lang` and `dir` attributes of the page. */
  tag: string
  dir: 'ltr' | 'rtl'
  t: (key: DictKey, vars?: Vars) => string
  /** The words of one part of more/. */
  part: <P extends Record<string, string>>(part: P) => (key: keyof P & string, vars?: Vars) => string
  /** A link of this site, in the same language. */
  to: (href: string) => string
}

export async function spoken(search: Search): Promise<Spoken> {
  const { lang: q } = await search
  const one = Array.isArray(q) ? q[0] : q
  const lang = isLang(one) ? one : 'en'
  await loadWords(lang)
  const { tag, dir } = languageOf(lang)
  return { lang, tag, dir, t: (key, vars) => translate(lang, key, vars), part: (part) => (key, vars) => say(lang, part, key, vars), to: linkIn(lang) }
}

/** A page's title beside the exhibition's name, in the page's language. */
export const titled = (s: Spoken, title: string) => `${title} — ${s.t('site.name')}`

/** The same page in every language, for search engines. */
export const alternates = (path: string): Metadata['alternates'] => ({ canonical: path, languages: Object.fromEntries(LANGS.map((l) => [l.bcp47, l.id === 'en' ? path : `${path}?lang=${l.id}`])) })
