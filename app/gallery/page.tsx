import type { Metadata } from 'next'
import { MuseumClient } from '../MuseumClient'
import { searchWords } from '../../src/server/sutradhar'
import { linkCard } from '../linkCard'

/** Made anew every five minutes at most, for the curators' words and picture. */
export const revalidate = 300

export async function generateMetadata(): Promise<Metadata> {
  const w = await searchWords()
  return { title: 'Virtual Gallery — Hand Block Printing', ...(w.description ? { description: w.description } : {}), ...linkCard(w) }
}

/** The 3D museum (default exhibition). A fully client-side WebGL experience; this page is its host. */
export default function GalleryPage() {
  return <MuseumClient />
}
