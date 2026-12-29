import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { goneTo } from '../../../src/server/gone'
import { hasRole } from '@/server/auth'
import { makerForPage, pageUser } from '@/server/pages'
import { inWords } from '../../../src/museum/i18n/core'
import { rich } from '../../../src/museum/i18n/rich'
import { pages } from '../../../src/museum/i18n/more/pages'
import { spoken, type Search } from '../../../src/museum/i18n/page'
import { cropped } from '../../../src/museum/sutradhar/focus'
import { settled } from '../../../src/server/sutradhar'
import { PageLang } from '../../PageLang'
import '../../../src/museum/ui/standalone.css'

/**
 * /makers/<id> — accessible, server-rendered "Meet the maker" page (works without WebGL).
 * Shows only what the workshop supplied. Stand-in profiles (`placeholder`) are not public: visitors
 * get a 404, curators and above see a preview marked "Hidden from visitors".
 */
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }>; searchParams: Search }

const safeUrl = (u: string) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : '')
const safeImg = (u: string) => (/^(https?:\/\/|\/)[^\s]*$/i.test(u.trim()) ? u.trim() : '')

async function load(id: string) {
  try {
    const data = await makerForPage(decodeURIComponent(id))
    if (data?.maker.placeholder) {
      const u = await pageUser()
      if (!u || !hasRole(u.role, 'curator')) return null
    }
    return data
  } catch {
    return null
  }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const s = await spoken(searchParams)
  const data = await load((await params).id)
  if (!data) return { title: `${s.part(pages)('maker.missing')} — ${s.t('site.short')}` }
  const m = data.maker
  return {
    title: `${m.name} — ${s.t('maker.meet')}`,
    description: m.bio.slice(0, 160) || undefined,
    ...(m.placeholder ? { robots: { index: false, follow: false } } : {}),
  }
}

export default async function MakerPage({ params, searchParams }: Props) {
  const s = await spoken(searchParams)
  const p = s.part(pages)
  const { id } = await params
  const data = await load(id)
  if (!data) {
    const to = await goneTo(`/makers/${id}`)
    if (to) permanentRedirect(to)
    notFound()
  }
  const { maker: m, works } = data
  const portrait = safeImg(m.portrait)
  const cut = cropped(portrait, await settled())
  const links = [
    { label: s.t('maker.visit'), href: safeUrl(m.website), primary: true },
    { label: p('maker.commission.piece'), href: safeUrl(m.commissionUrl), primary: false },
    { label: s.t('maker.buy'), href: safeUrl(m.shopUrl), primary: false },
  ].filter((l) => l.href)
  const facts: [string, string][] = [
    [p('maker.craft'), m.craft],
    [p('maker.place'), m.cluster],
    [p('maker.contact'), m.contact],
  ].filter((f): f is [string, string] => !!f[1])

  return (
    <main className="sp-root" lang={s.tag} dir={s.dir}>
      <PageLang tag={s.tag} dir={s.dir} />
      <article className="sp-wrap" aria-labelledby="maker-name">
        <nav className="sp-nav" aria-label={p('page.museum')}>
          <a href={s.to('/gallery')}><span className="ui-onward" aria-hidden="true">←</span> {p('page.back')}</a>
        </nav>

        <div className="sp-head">
          {portrait ? (
            // Plain <img>: portraits come from the media library / S3 (any origin).
            <img className="sp-portrait" src={portrait} {...cut} alt={s.t('maker.portrait', { name: m.name })} width={144} height={144} />
          ) : (
            <div className="sp-portrait sp-portrait--empty" aria-hidden="true">?</div>
          )}
          <div>
            <div className="sp-kicker">{s.t('maker.meet')}</div>
            <h1 className="sp-title" id="maker-name">{m.name}</h1>
            {m.placeholder ? (
              <span className="sp-badge" lang="en">Hidden from visitors</span>
            ) : m.verified ? (
              <span className="sp-badge sp-badge--ok">{s.t('maker.verified')}</span>
            ) : null}
          </div>
        </div>

        {facts.length > 0 && (
          <dl className="sp-facts">
            {facts.map(([k, v]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {m.bio && <p className="sp-bio">{m.bio}</p>}

        {links.length > 0 && (
          <div className="sp-actions">
            {links.map((l) => (
              <a key={l.label} className={`sp-btn${l.primary ? ' sp-btn--primary' : ''}`} href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label}
                <span className="visually-hidden"> {p('maker.tab')}</span> ↗
              </a>
            ))}
          </div>
        )}

        {works.length > 0 && (
          <section aria-labelledby="maker-works">
            <h2 id="maker-works" className="sp-kicker" style={{ marginTop: 32 }}>{p('maker.works')}</h2>
            <ul className="sp-list">
              {works.map((w) => (
                <li key={`${w.exhibition.slug}/${w.collection}/${w.id}`}>
                  {rich(p(w.collection === 'artworks' ? 'maker.work' : 'maker.piece'), {
                    title: inWords(s.lang, w.title),
                    exhibition: (
                      <a className="sp-link" href={s.to(w.exhibition.isDefault ? '/gallery' : `/gallery/${encodeURIComponent(w.exhibition.slug)}`)}>
                        {inWords(s.lang, w.exhibition.title)}
                      </a>
                    ),
                  })}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="sp-note">
          {p('maker.note')}
        </p>
      </article>
    </main>
  )
}
