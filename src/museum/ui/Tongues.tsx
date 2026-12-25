'use client'
/** The choice of a language: every one by its own name, in its own letters, with the English name beside it. */
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { langsOffered, languageOf, setLang, useLang, useLangStore, useT, type Lang } from '../i18n'
import { stepTo } from './stepTo'
import './tongues.css'

export const IconGlobe = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.6 3.6 5.4 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.4-3.6-8.5S9.6 6.1 12 3.5z" />
  </svg>
)

/** A line under the names while the chosen language is one no fluent reader has gone through. */
export function DraftNote() {
  const t = useT()
  return languageOf(useLang()).draft ? <p className="ui-tongues__draft">{t('lang.draft')}</p> : null
}

/** The list: arrows step through its two columns, a letter leads to the next English name that begins with it. */
export function Tongues({ onPick }: { onPick: () => void }) {
  const lang = useLangStore((s) => s.asked)
  const t = useT()
  const langs = langsOffered()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const b = box.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
    b?.focus({ preventScroll: true })
    b?.scrollIntoView({ block: 'nearest' })
  }, [])
  const key = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const all = [...e.currentTarget.querySelectorAll('button')]
    const cols = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length
    const to = stepTo(e.key, Math.max(0, all.indexOf(document.activeElement as HTMLButtonElement)), cols, langs.map((l) => l.name))
    if (to === null) return
    e.preventDefault()
    e.stopPropagation()
    all[to].focus()
  }
  const choose = (l: Lang) => {
    void setLang(l)
    onPick()
  }
  return (
    <>
      <div ref={box} className="ui-tongues" role="menu" aria-label={t('lang.choose')} onKeyDown={key}>
        {langs.map((l) => (
          <button key={l.id} type="button" role="menuitemradio" aria-checked={lang === l.id} tabIndex={lang === l.id ? 0 : -1} className="ui-tongues__one" onClick={() => choose(l.id)}>
            <span className="ui-tongues__own" lang={l.tag} dir={l.dir}>
              {l.native}
            </span>
            {l.id !== 'en' && <small lang="en">{l.name}</small>}
          </button>
        ))}
      </div>
      <DraftNote />
    </>
  )
}
