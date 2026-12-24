/** The visitor's language: a button of the toolbar (`LanguageMenu`), and one with its name on the entry screen and in the settings (`LanguageSwitch`). */
import { useEffect, useRef, useState } from 'react'
import { languageOf, useLang, useT } from '../i18n'
import { IconGlobe, Tongues } from './Tongues'

function usePopover() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      root.current?.querySelector('button')?.focus()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])
  const picked = () => {
    setOpen(false)
    root.current?.querySelector('button')?.focus({ preventScroll: true })
  }
  return { open, setOpen, root, picked }
}

export function LanguageMenu() {
  const { open, setOpen, root, picked } = usePopover()
  const t = useT()
  const now = languageOf(useLang()).native
  return (
    <div className="ui-quality ui-lang" ref={root}>
      <button
        type="button"
        className="ui-icon-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('lang.label')}: ${now}`}
        data-tip={open ? undefined : `${t('hud.languageTip')} · ${now}`}
        onClick={() => setOpen((v) => !v)}
      >
        <IconGlobe />
      </button>
      {open && (
        <div className="ui-quality__menu ui-panel">
          <div className="ui-kicker ui-quality__menu-title">{t('lang.label')}</div>
          <Tongues onPick={picked} />
        </div>
      )}
    </div>
  )
}

/** The language by its own name on a button that opens the list: on the entry screen, and `within` the settings, where the list pushes the rest down. */
export function LanguageSwitch({ className = '', within }: { className?: string; within?: boolean }) {
  const { open, setOpen, root, picked } = usePopover()
  const t = useT()
  const l = languageOf(useLang())
  return (
    <div className={`ui-langpick${within ? ' ui-langpick--in' : ''} ${className}`} ref={root}>
      <button type="button" className="ui-langpick__btn" aria-haspopup="menu" aria-expanded={open} aria-label={`${t('lang.label')}: ${l.native}`} onClick={() => setOpen((v) => !v)}>
        <IconGlobe />
        <span lang={l.tag} dir={l.dir}>
          {l.native}
        </span>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.5 4.5L6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div className="ui-langpick__list ui-panel">
          <Tongues onPick={picked} />
        </div>
      )}
    </div>
  )
}
