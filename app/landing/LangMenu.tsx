'use client'
/** The languages behind one button in the top bar: links, so that they also work before the page has woken up. */
import { useEffect, useRef } from 'react'
import { offered, type Lang } from '../../src/museum/i18n/core'
import { languageOf } from '../../src/museum/i18n/languages'
import { IconGlobe } from '../../src/museum/ui/Tongues'
import '../../src/museum/ui/tongues.css'

export function LangMenu({ lang, langs, label }: { lang: Lang; langs: Lang[]; label: string }) {
  const box = useRef<HTMLDetailsElement>(null), now = languageOf(lang)
  useEffect(() => {
    const shut = (e: Event) => { const d = box.current; if (!d?.open) return; if (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as Node)) { d.open = false; if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus() } }
    addEventListener('pointerdown', shut); addEventListener('keydown', shut)
    return () => { removeEventListener('pointerdown', shut); removeEventListener('keydown', shut) }
  }, [])
  return (
    <details ref={box} className="lp-tongue">
      <summary aria-label={`${label}: ${now.native}`} title={label}><IconGlobe /><span className="lp-tongue__now" lang={now.tag} dir={now.dir}>{now.native}</span></summary>
      <nav className="lp-tongue__list" aria-label={label}><div className="ui-tongues">
        {offered(langs).map((l) => <a key={l.id} className="ui-tongues__one" href={`/?lang=${l.id}`} hrefLang={l.tag} aria-current={l.id === lang ? 'true' : undefined}><span className="ui-tongues__own" lang={l.tag} dir={l.dir}>{l.native}</span>{l.id !== 'en' && <small lang="en">{l.name}</small>}</a>)}
      </div></nav>
    </details>
  )
}
