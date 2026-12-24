/** Title / label lookup for any item kind (favourites list, captions, comments). */
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import type { SelectionKind } from '../state/store'
import { dayIn, getLang, tr } from '../i18n'

export interface ItemSummary {
  kind: SelectionKind
  id: string
  title: string
  image?: string
}

export function itemSummary(kind: SelectionKind, id: string): ItemSummary | null {
  const base = { kind, id }
  switch (kind) {
    case 'artwork': {
      const a = ARTWORKS.find((x) => x.id === id)
      return a ? { ...base, title: a.title, image: a.image } : null
    }
    case 'exhibit': {
      const e = EXHIBITS.find((x) => x.id === id)
      return e ? { ...base, title: e.title } : null
    }
    case 'infographic': {
      const g = INFOGRAPHICS.find((x) => x.id === id)
      return g ? { ...base, title: g.title } : null
    }
    case 'video': {
      const v = VIDEOS.find((x) => x.id === id)
      return v ? { ...base, title: v.title, image: v.poster } : null
    }
    case 'object': {
      const o = SCENE_OBJECTS.find((x) => x.id === id)
      return o ? { ...base, title: o.title } : null
    }
  }
}

export function formatDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const mins = (Date.now() - d.getTime()) / 60000
  if (mins < 1) return tr('ago.now')
  if (mins < 60) return tr('ago.minutes', { n: Math.floor(mins) })
  if (mins < 60 * 24) return tr('ago.hours', { n: Math.floor(mins / 60) })
  return dayIn(getLang(), d)
}
