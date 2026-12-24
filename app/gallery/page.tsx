import type { Metadata } from 'next'
import { pages } from '../../src/museum/i18n/more/pages'
import { alternates, spoken, titled, type Search } from '../../src/museum/i18n/page'
import { MuseumClient } from '../MuseumClient'
import { searchWords } from '../../src/server/sutradhar'
import { linkCard, wordsIn } from '../linkCard'

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const s = await spoken(searchParams)
  const w = wordsIn(s, await searchWords())
  return { title: titled(s, s.part(pages)('page.gallery')), ...(w.description ? { description: w.description } : {}), alternates: alternates('/gallery'), ...linkCard(w, s) }
}

/** The 3D museum (default exhibition). A fully client-side WebGL experience; this page is its host. */
export default function GalleryPage() {
  return <MuseumClient />
}
