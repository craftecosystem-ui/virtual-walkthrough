/** The home page as the curators want it: what they set in Sutradhar, else as it was made (src/museum/config/home.ts). Its words: `spoken` in i18n/page.ts. */
import type { CSSProperties } from 'react'
import { FEATURES, NAV, SECTIONS, SPACES } from '../../src/museum/config/home'
import { languageOf, type Lang } from '../../src/museum/i18n/core'
import { focusOf } from '../../src/museum/sutradhar/focus'
import { nearest, readScope } from '../../src/museum/sutradhar/reach'
import { settingIn } from '../../src/museum/sutradhar/settings'
import { dayNow } from '../../src/museum/sutradhar/works'
import { settled } from '../../src/server/sutradhar'
import { SITE } from '../../src/site'

export async function homePage(lang: Lang) {
  const rows = await settled(), at = { exhibition: SITE.defaultExhibitionId, lang }
  /** Those the curators named, in their order; all when they named none. */
  const chosen = <T extends { id: string }>(all: readonly T[], ids: readonly string[]) => (ids.length ? ids.flatMap((id) => all.filter((x) => x.id === id)) : all)
  const spaces = chosen(SPACES, settingIn(rows, 'home', 'cards', at)).map((s) => ({ ...s, picture: settingIn(rows, 'front', `space.${s.id}.picture`, at) }))
  const features = chosen(FEATURES, settingIn(rows, 'home', 'features', at)).map((f) => ({ ...f, picture: settingIn(rows, 'front', `feature.${f.id}.picture`, at) }))
  const all = SECTIONS.map(([id]) => id), order = settingIn(rows, 'home', 'sections', at)
  const sections = order.length ? order.flatMap((k) => all.filter((id) => id === k)) : all
  const nav = sections.flatMap((k) => NAV.filter((id) => id === k))
  const text = settingIn(rows, 'home', 'news', at), today = dayNow()
  const from = settingIn(rows, 'home', 'newsFrom', at), until = settingIn(rows, 'home', 'newsUntil', at)
  // a notice is for everybody: where it was not written in this language, the one without a language is shown, as English
  const said = languageOf((readScope(nearest(rows, 'home.news', at)?.scope ?? '')?.lang ?? 'en') as Lang)
  const accent = settingIn(rows, 'look', 'accent', at)
  return {
    style: accent ? ({ '--lp-accent': accent } as CSSProperties) : undefined,
    spaces,
    features,
    access: settingIn(rows, 'home', 'access', at),
    nav,
    sections,
    /** Its number among those that have one. */
    place: (section: string) => nav.findIndex((id) => id === section) + 1,
    news: text && (!from || today >= from) && (!until || today <= until) ? { text, link: settingIn(rows, 'home', 'newsLink', at), tag: said.tag, dir: said.dir } : null,
    /** What of a picture stays in sight where it is cut; undefined: as made. */
    focus: (url: string | null) => focusOf(url, rows),
    hero: { picture: settingIn(rows, 'home', 'picture', at), film: settingIn(rows, 'home', 'film', at) },
  }
}
