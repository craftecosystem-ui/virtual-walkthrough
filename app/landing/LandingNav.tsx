'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Lang } from '../../src/museum/i18n/core'
import { LangMenu } from './LangMenu'

/** How the menu gives way where its words are longer than its room: closer together, then behind the button. */
const FITS = ['', 'is-tight', 'is-folded'] as const
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface NavLink {
  href: string
  label: string
  /** Its number, in the figures of the page's language. */
  num: string
}

/** The words of the bar, in the page's language (i18n/more/home.ts). */
export interface NavWords {
  brand: string
  sections: string
  open: string
  close: string
  enter: string
  enterMenu: string
  tour: string
  guide: string
  logoDc: string
  logoIit: string
  language: string
}

/**
 * The landing page's top bar. Transparent over the hero, it solidifies once the page scrolls,
 * tucks away while reading downwards and returns on the way back up. Below 1080 px, and
 * wherever they do not fit, the links move into a full-height menu sheet. Also drives the page's scroll-reveal motion (skipped
 * entirely under prefers-reduced-motion).
 *
 * The landing page scrolls inside `.lp` (the museum's global stylesheet locks <body>), so
 * every scroll listener / observer here is rooted on that element.
 */
export function LandingNav({ lang, langs, links, to, words }: { lang: Lang; langs: Lang[]; links: NavLink[]; to: { gallery: string; tour: string; guide: string }; words: NavWords }) {
  const barRef = useRef<HTMLElement>(null)
  const menuBtnRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [solid, setSolid] = useState(false)
  const [tucked, setTucked] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [fit, setFit] = useState<(typeof FITS)[number]>('')

  // The logos keep their size; the menu is measured in its own language and letters.
  useBeforePaint(() => {
    const nav = barRef.current
    const bar = nav?.firstElementChild
    if (!nav || !bar) return
    const measure = () => {
      const was = FITS.filter((f) => f && nav.classList.contains(f))
      nav.classList.remove('is-tight', 'is-folded')
      const fits = () => {
        const s = getComputedStyle(bar)
        const room = bar.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
        const gaps = parseFloat(s.columnGap) * 2
        return [...bar.children].reduce((n, c) => n + (c instanceof HTMLElement ? Math.max(c.offsetWidth, c.scrollWidth) : 0), gaps) <= room + 1
      }
      let now: (typeof FITS)[number] = ''
      if (window.innerWidth > 1080 && !fits()) {
        nav.classList.add('is-tight')
        now = fits() ? 'is-tight' : 'is-folded'
      }
      nav.classList.remove('is-tight')
      nav.classList.add(...was)
      setFit(now)
    }
    measure()
    void document.fonts?.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [links])

  // Scroll state (solid / tucked).
  useEffect(() => {
    const root = barRef.current?.closest<HTMLElement>('.lp')
    if (!root) return
    let last = root.scrollTop
    let raf = 0
    const update = () => {
      raf = 0
      const y = root.scrollTop
      const heroH = root.querySelector<HTMLElement>('.lp-hero')?.offsetHeight ?? window.innerHeight
      setSolid(y > 24)
      if (Math.abs(y - last) > 6) {
        setTucked(y > last && y > heroH * 0.6)
        last = y
      }
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    root.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      root.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [])

  // Current section → aria-current on its link.
  useEffect(() => {
    const root = barRef.current?.closest<HTMLElement>('.lp')
    if (!root || !('IntersectionObserver' in window)) return
    const ids = links.map((l) => l.href).filter((h) => h.startsWith('#')).map((h) => h.slice(1))
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e)
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id)
      },
      { root, rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    const clear = () => {
      if (root.scrollTop < (root.querySelector<HTMLElement>('.lp-hero')?.offsetHeight ?? 0) * 0.5) setActive(null)
    }
    root.addEventListener('scroll', clear, { passive: true })
    return () => {
      io.disconnect()
      root.removeEventListener('scroll', clear)
    }
  }, [links])

  // Scroll-reveal: content rises in gently as it enters the viewport.
  useEffect(() => {
    const root = barRef.current?.closest<HTMLElement>('.lp')
    if (!root || !('IntersectionObserver' in window)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const els = [...root.querySelectorAll<HTMLElement>('[data-reveal]')]
    const vh = root.clientHeight
    // Anything already on screen stays put; only content below the fold animates.
    const below = els.filter((el) => el.getBoundingClientRect().top > vh * 0.92)
    if (!below.length) return
    root.dataset.motion = 'on'
    below.forEach((el) => el.classList.add('is-pending'))
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const el = e.target as HTMLElement
          el.classList.add('is-in')
          el.classList.remove('is-pending')
          io.unobserve(el)
        }
      },
      { root, rootMargin: '0px 0px -8% 0px', threshold: 0.01 },
    )
    below.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  // Menu sheet: lock page scroll, Esc closes, focus moves in and back.
  const close = useCallback((restoreFocus = true) => {
    setOpen(false)
    if (restoreFocus) menuBtnRef.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!open) return
    const root = barRef.current?.closest<HTMLElement>('.lp')
    root?.classList.add('is-locked')
    sheetRef.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key !== 'Tab' || !sheetRef.current) return
      const items = [menuBtnRef.current, ...sheetRef.current.querySelectorAll<HTMLElement>('a')].filter((x): x is HTMLElement => !!x)
      const i = items.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i === items.length - 1 ? 0 : i + 1
      e.preventDefault()
      items[next]?.focus()
    }
    const onResize = () => window.innerWidth > 1080 && fit !== 'is-folded' && close(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      root?.classList.remove('is-locked')
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [open, close, fit])

  const cls = ['lp-nav', solid || open ? 'is-solid' : '', tucked && !open ? 'is-tucked' : '', open ? 'is-open' : '', fit].filter(Boolean).join(' ')

  return (
    <header ref={barRef} className={cls}>
      <div className="lp-nav__bar">
        <a className="lp-nav__brand lp-plaque" href="#top" aria-label={words.brand} onClick={() => open && close(false)}>
          <img src="/brand/dc-handicrafts.png" width={642} height={240} alt={words.logoDc} />
        </a>

        <nav className="lp-nav__links" aria-label={words.sections}>
          {links.map((l) => (
            <a key={l.href} href={l.href} aria-current={active && l.href === `#${active}` ? 'true' : undefined}>
              {l.label}
            </a>
          ))}
        </nav>

        <div className="lp-nav__end">
          <LangMenu lang={lang} langs={langs} label={words.language} />
          <a className="lp-nav__cta" href={to.gallery}>
            {words.enter}
          </a>
          <span className="lp-nav__iit lp-plaque">
            <img src="/brand/iit-kharagpur.svg" width={268} height={300} alt={words.logoIit} />
          </span>
          <button
            ref={menuBtnRef}
            type="button"
            className="lp-nav__menu-btn"
            aria-expanded={open}
            aria-controls="lp-menu"
            aria-label={open ? words.close : words.open}
            onClick={() => setOpen((v) => !v)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      <div id="lp-menu" ref={sheetRef} className="lp-menu" hidden={!open}>
        <nav aria-label={words.sections}>
          <ol className="lp-menu__links">
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => close(false)}>
                  <span className="lp-menu__num">{l.num}</span>
                  {l.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="lp-menu__cta">
          <a className="lp-btn lp-btn--primary" href={to.gallery}>
            {words.enterMenu}
          </a>
          <a className="lp-btn lp-btn--line" href={to.tour}>
            {words.tour}
          </a>
          <a className="lp-menu__guide" href={to.guide}>
            {words.guide}
          </a>
        </div>
      </div>
    </header>
  )
}
