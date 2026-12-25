/** The language of a page that is read and not walked: the address says it, `?lang=hi`, and every link on the page passes it on. For the server. */
import type { Metadata } from 'next'
import { settled } from '../../server/sutradhar'
import { SITE } from '../../site'
import { SETTINGS, settingIn } from '../sutradhar/settings'
import { format, isLang, languageOf, LANGS, loadWords, offered, say, translate, type DictKey, type Lang, type Vars } from './core'
import { zoneName } from './zones'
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
  /** A room's name. */
  room: (id: string) => string
  /** The languages the curators offer. */
  langs: typeof LANGS
}

export async function spoken(search: Search): Promise<Spoken> {
  const { lang: q } = await search
  const one = Array.isArray(q) ? q[0] : q
  const rows = await settled(), langs = offered(settingIn(rows, 'languages', 'list', {}))
  const lang = [one, 'en' as const, langs[0].id].find((l): l is Lang => isLang(l) && langs.some((x) => x.id === l))!
  const at = { exhibition: SITE.defaultExhibitionId, lang }
  /** What the curators set for a text goes before the museum's own (settings.ts, `front` and `words`). */
  const own = (key: string) => {
    const [group, field] = key.startsWith('home.') ? (['front', key.slice(5)] as const) : (['words', key] as const)
    return field in SETTINGS[group].fields ? settingIn(rows, group, field, at) : ''
  }
  await loadWords(lang)
  const { tag, dir } = languageOf(lang)
  return {
    lang, tag, dir, langs,
    t: (key, vars) => { const set = own(key); return set ? format(set, vars, lang) : translate(lang, key, vars) },
    part: (part) => (key, vars) => { const set = own(key); return set ? format(set, vars, lang) : say(lang, part, key, vars) },
    to: linkIn(lang),
    room: (id) => settingIn(rows, 'rooms', 'name', { ...at, room: id }) || zoneName(id, lang),
  }
}

/** A page's title beside the exhibition's name, in the page's language. */
export const titled = (s: Spoken, title: string) => `${title} — ${s.t('site.name')}`

/** The same page in every language, for search engines. */
export const alternates = (path: string, langs = LANGS): Metadata['alternates'] => ({ canonical: path, languages: Object.fromEntries(langs.map((l) => [l.bcp47, l.id === 'en' ? path : `${path}?lang=${l.id}`])) })
