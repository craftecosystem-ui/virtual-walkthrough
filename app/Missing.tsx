'use client'

import Link from 'next/link'
import { bcp47, languageOf, say, useLang } from '../src/museum/i18n'
import { linkIn } from '../src/museum/i18n/link'
import { pages } from '../src/museum/i18n/more/pages'
import { PageLang } from './PageLang'

/** A missing page cannot see its address on the server: it turns to the visitor's language once it is open. */
export function Missing() {
  const lang = useLang()
  const to = linkIn(lang)
  return (
    <main className="lp" lang={bcp47(lang)} dir={languageOf(lang).dir} style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '2rem 1rem' }}>
      <PageLang tag={bcp47(lang)} dir={languageOf(lang).dir} />
      <div className="lp-wrap">
        <p className="lp-eyebrow">{say(lang, pages, 'missing.kicker')}</p>
        <h1 style={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 400, fontSize: 'clamp(2rem, 6vw, 3.5rem)', margin: '0.5rem 0 1.5rem' }}>{say(lang, pages, 'missing.title')}</h1>
        <p style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link className="lp-btn lp-btn--primary" href={to('/gallery')}>
            {say(lang, pages, 'missing.enter')}
          </Link>
          <Link className="lp-btn" href={to('/')}>
            {say(lang, pages, 'missing.home')}
          </Link>
        </p>
      </div>
    </main>
  )
}
