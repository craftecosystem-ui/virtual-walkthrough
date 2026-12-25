import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { goneTo } from '../../../src/server/gone'
import { exhibitionForPage } from '@/server/pages'
import { pages } from '../../../src/museum/i18n/more/pages'
import { spoken, type Search } from '../../../src/museum/i18n/page'
import { searchWords } from '../../../src/server/sutradhar'
import { linkCard } from '../../linkCard'
import { MuseumClient } from '../../MuseumClient'
import { PageLang } from '../../PageLang'
import '../../../src/museum/ui/standalone.css'

/**
 * /gallery/<slug> — the same building with another exhibition's content (multi-exhibition platform).
 * Unknown slug → 404. A draft is shown only to curators and above (preview); everyone else
 * gets a "not on view" page.
 */
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; searchParams: Search }

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params
  const s = await spoken(searchParams)
  const ex = await exhibitionForPage(slug)
  if (!ex || !ex.visible) return { title: `${s.part(pages)('expo.page')} — ${s.t('site.short')}`, robots: { index: false } }
  const w = await searchWords(s.lang, ex.id)
  return {
    title: w.title || `${ex.title} — ${s.t('site.short')}`,
    description: w.description || ex.subtitle || undefined,
    ...(w.title || w.description || w.picture || w.hidden ? linkCard({ title: ex.title, description: ex.subtitle || undefined, ...w }, s) : {}),
    ...(ex.status !== 'published' ? { robots: { index: false, follow: false } } : {}),
  }
}

export default async function ExhibitionPage({ params, searchParams }: Props) {
  const { slug } = await params
  const ex = await exhibitionForPage(slug)
  if (!ex) {
    const to = await goneTo(`/gallery/${slug}`)
    if (to) permanentRedirect(to)
    notFound()
  }
  if (!ex.visible) {
    const s = await spoken(searchParams)
    const p = s.part(pages)
    return (
      <main className="sp-root" lang={s.tag} dir={s.dir}>
        <PageLang tag={s.tag} dir={s.dir} />
        <div className="sp-wrap">
          <nav className="sp-nav" aria-label={p('page.museum')}>
            <a href={s.to('/gallery')}><span className="ui-onward" aria-hidden="true">←</span> {p('page.back')}</a>
          </nav>
          <div className="sp-kicker">{p('expo.page')}</div>
          <h1 className="sp-title">{p('expo.closed')}</h1>
          <p className="sp-sub">{p('expo.closed.text')}</p>
          <a className="sp-btn sp-btn--primary" href={s.to('/gallery')}>{p('expo.closed.go')}</a>
        </div>
      </main>
    )
  }
  return <MuseumClient exhibition={ex.slug} />
}
