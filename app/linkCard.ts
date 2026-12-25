/** What a search engine lists and a messenger shows of a link: the museum's own words, or the curators' (server/sutradhar.ts `search`). */
import type { Metadata } from 'next'
import { en } from '../src/museum/i18n/en'
import { home } from '../src/museum/i18n/more/home'
import type { Spoken } from '../src/museum/i18n/page'

const PICTURE = { url: '/brand/og-image.jpg', width: 1200, height: 630 }

export interface Words { title?: string; description?: string; picture?: string; hidden?: true }

/** In English without `s`. */
export function linkCard(w: Words = {}, s?: Spoken): Metadata {
  const own = s?.t('site.title') ?? en['site.title']
  const title = w.title || own
  const description = w.description || (s?.part(home)('home.share') ?? home['home.share'])
  const picture = w.picture ? { url: w.picture, alt: title } : { ...PICTURE, alt: own }
  return {
    ...(w.hidden ? { robots: { index: false, follow: false } } : {}),
    openGraph: { type: 'website', siteName: s?.t('site.name') ?? en['site.name'], title, description, images: [picture] },
    twitter: { card: 'summary_large_image', title, description, images: [picture.url] },
  }
}
