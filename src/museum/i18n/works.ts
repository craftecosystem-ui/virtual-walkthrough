/**
 * Every text that stands beside the works and not in en.ts, with the Hindi and Bengali it already has: titles, descriptions,
 * alternative texts, the panels, the exhibition's own words, links and the stops of the guided tour. A language translates them
 * by their English (words/<language>.json, `works`). For the tools that hand the English out and for the tests, never for the page.
 *
 * What a visitor cannot meet is left out: objects that neither open nor are described.
 */
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { EXHIBITION_TITLE, INFOGRAPHICS, RECEPTION_WELCOME } from '../config/infographics'
import { SCENE_OBJECTS } from '../config/objects'
import { TOUR_STOPS } from '../config/tour'
import { VIDEOS } from '../config/videos'
import { AS_RECORDED } from './record'
import { TOUR_TEXT } from './tourText'

export type WorkGroup = 'exhibition' | 'tour' | 'panels' | 'titles' | 'facts' | 'texts' | 'pictures' | 'links'
export interface WorkText {
  group: WorkGroup
  en: string
  hi?: string
  bn?: string
}

type First = 'hi' | 'bn'
type Own = Partial<Record<First, string>>

export function workTexts(): WorkText[] {
  const all = new Map<string, WorkText & { times: number; has: Record<First, number> }>()
  const put = (group: WorkGroup, en: unknown, own: Own = {}) => {
    if (typeof en !== 'string' || !/\p{L}{2}/u.test(en)) return
    let t = all.get(en)
    if (!t) all.set(en, (t = { group, en, times: 0, has: { hi: 0, bn: 0 } }))
    t.times++
    for (const l of ['hi', 'bn'] as const)
      if (own[l]?.trim() && own[l] !== en) {
        t[l] ??= own[l]
        t.has[l]++
      }
  }
  /** One field of an item, with what its `i18n` has for it. */
  const field = (group: WorkGroup, item: object, name: string) => {
    const it = item as Record<string, unknown> & { i18n?: Partial<Record<First, Record<string, unknown>>> }
    const v = it[name]
    // a copy of the English is no translation (loc() reads it the same way)
    const own = (l: First, i?: number) => {
      const o = it.i18n?.[l]?.[name]
      return (i === undefined ? o : Array.isArray(o) ? o[i] : undefined) as string | undefined
    }
    if (Array.isArray(v)) v.forEach((s, i) => put(group, s, { hi: own('hi', i), bn: own('bn', i) }))
    else put(group, v, { hi: own('hi'), bn: own('bn') })
  }
  const links = (item: { links?: { label: string; note?: string }[] }) => {
    for (const l of item.links ?? []) {
      put('links', l.label)
      put('links', l.note)
    }
  }

  for (const f of ['kicker', 'title', 'subtitle', 'intro']) field('exhibition', EXHIBITION_TITLE, f)
  for (const f of ['title', 'body']) field('exhibition', RECEPTION_WELCOME, f)
  for (const s of TOUR_STOPS)
    for (const f of ['place', 'title', 'text'] as const) put('tour', s[f], { hi: s.i18n?.hi?.[f] ?? TOUR_TEXT[s.id]?.hi?.[f], bn: s.i18n?.bn?.[f] ?? TOUR_TEXT[s.id]?.bn?.[f] })
  for (const g of INFOGRAPHICS) for (const f of ['kicker', 'title', 'body', 'steps', 'alt']) field('panels', g, f)
  const met = SCENE_OBJECTS.filter((o) => o.interactive || o.description)
  for (const x of [...ARTWORKS, ...EXHIBITS, ...VIDEOS, ...met]) field('titles', x, 'title')
  for (const x of [...ARTWORKS, ...EXHIBITS]) for (const f of ['tradition', 'artisan', 'region', 'material', 'technique']) field('facts', x, f)
  for (const a of ARTWORKS) {
    put('facts', a.year)
    for (const [k, v] of Object.entries(a.metadata ?? {})) {
      put('facts', k)
      if (!AS_RECORDED.includes(k) && k !== 'Size') put('facts', v)
    }
  }
  for (const x of [...ARTWORKS, ...EXHIBITS, ...VIDEOS, ...met]) for (const f of ['description', 'context']) field('texts', x, f)
  for (const x of [...ARTWORKS, ...EXHIBITS, ...VIDEOS, ...met]) field('pictures', x, 'alt')
  for (const x of [...ARTWORKS, ...EXHIBITS, ...met]) links(x as Parameters<typeof links>[0])

  // Hindi or Bengali counts only where every item with this English has it
  return [...all.values()].map(({ times, has, ...t }) => ({ ...t, hi: has.hi === times ? t.hi : undefined, bn: has.bn === times ? t.bn : undefined }))
}
