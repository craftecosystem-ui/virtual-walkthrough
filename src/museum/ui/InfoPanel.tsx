import { useEffect, useRef, useState } from 'react'
import { nothingFocused, opened } from '../a11y/focus'
import { itemKey, useMuseum, type Selection } from '../state/store'
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import { toggleFavorite } from '../api/social'
import { CommentThread } from './Comments'
import { IconClose, IconCube, IconHeart, IconPause, IconPlay } from './icons'
import { inWords, loc, useLang, useT, type Lang, type T, numberIn } from '../i18n'
import { recordIn } from '../i18n/record'
import { openExamine } from './deepzoom/deepZoomStore'
import { filmFile } from '../media/filmWords'
import { LargePicture } from './LargePicture'
import { MakerCard } from './MakerCard'
import { ItemLinks } from './ItemLinks'
import { ShareButton } from '../share/ShareButton'
import { StaffEditLink } from '../staff/StaffGate'
import { setting } from '../sutradhar/settings'
import { relatedTo, workOf } from '../sutradhar/works'
import { itemTitle } from '../i18n/content'
import { itemSummary } from './items'
import { Listen } from './Listen'

/**
 * CUSTOM WINDOW EVENTS (video screens):
 *   'museum:video_toggle'  detail { id }            — dispatched here when the visitor presses
 *                                                     Play / Pause for a video; the video
 *                                                     component should toggle playback.
 *   'museum:video_state'   detail { id, playing }   — OPTIONAL, dispatched by the video
 *                                                     component whenever playback starts/stops so
 *                                                     the button label stays in sync.
 */
export const VIDEO_TOGGLE_EVENT = 'museum:video_toggle'
export const VIDEO_STATE_EVENT = 'museum:video_state'

const videoPlaying = new Map<string, boolean>()
if (typeof window !== 'undefined') {
  window.addEventListener(VIDEO_STATE_EVENT, (e: Event) => {
    const d = (e as CustomEvent<{ id?: string; playing?: boolean }>).detail
    if (d?.id) videoPlaying.set(d.id, !!d.playing)
  })
}

function useVideoPlaying(id: string | undefined) {
  const [state, setState] = useState<{ id?: string; playing: boolean | null }>({ id, playing: id ? (videoPlaying.get(id) ?? null) : null })
  if (state.id !== id) setState({ id, playing: id ? (videoPlaying.get(id) ?? null) : null })
  useEffect(() => {
    if (!id) return
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ id?: string; playing?: boolean }>).detail
      if (d?.id === id) setState({ id, playing: !!d.playing })
    }
    window.addEventListener(VIDEO_STATE_EVENT, on)
    return () => window.removeEventListener(VIDEO_STATE_EVENT, on)
  }, [id])
  return [state.id === id ? state.playing : null, (playing: boolean) => setState({ id, playing })] as const
}

interface ViewModel {
  kicker: string
  title: string
  facts: [string, string][]
  paragraphs: { heading?: string; text: string }[]
  steps?: string[]
  metadata?: [string, string][]
  image?: string
  /** Alternative text for the image (falls back to the title). */
  alt?: string
  /** Argument for store.inspect(): an exhibit id, or 'object:<id>'. */
  inspectId?: string
  inspectLabel?: string
  videoId?: string
  /** Artwork id for the full-screen "Examine closely" deep-zoom viewer. */
  examineId?: string
  credit?: { author: string; source: string; license: string }
  related?: { label: string; selection: Selection }
}

function fact(label: string, value: string | undefined): [string, string][] {
  return value && value.trim() ? [[label, value]] : []
}

function resolve(sel: Selection, t: T = (k) => k, lang: Lang = 'en'): ViewModel | null {
  const L = <O extends object, K extends keyof O & string>(o: O, f: K) => loc(o, f, lang)
  if (sel.kind === 'artwork') {
    const a = ARTWORKS.find((x) => x.id === sel.id)
    if (!a) return null
    const block = a.exhibitId ? EXHIBITS.find((e) => e.id === a.exhibitId) : undefined
    return {
      kicker: a.hero ? t('info.heroTextile') : t('info.textile'),
      title: L(a, 'title') ?? a.title,
      alt: L(a, 'alt'),
      facts: [
        ...fact(t('info.tradition'), L(a, 'tradition')),
        ...fact(t('info.artisan'), L(a, 'artisan')),
        ...fact(t('info.region'), L(a, 'region')),
        ...fact(t('info.material'), L(a, 'material')),
        ...fact(t('info.technique'), L(a, 'technique')),
        ...fact(t('info.year'), a.year && inWords(lang, a.year)),
      ],
      paragraphs: [
        ...(L(a, 'description') ? [{ text: L(a, 'description')! }] : []),
        ...(L(a, 'context') ? [{ heading: t('info.context'), text: L(a, 'context')! }] : []),
      ],
      metadata: a.metadata ? recordIn(lang, a.metadata) : undefined,
      image: a.image,
      inspectId: block?.id,
      inspectLabel: t('info.inspectBlock'),
      examineId: a.image || a.deepZoom || a.highRes ? a.id : undefined,
      related: block ? { label: t('info.printedWith', { title: L(block, 'title') ?? block.title }), selection: { kind: 'exhibit', id: block.id } } : undefined,
    }
  }
  if (sel.kind === 'exhibit') {
    const e = EXHIBITS.find((x) => x.id === sel.id)
    if (!e) return null
    const art = ARTWORKS.find((a) => a.id === e.artworkId)
    return {
      kicker: t('info.handBlock'),
      title: L(e, 'title') ?? e.title,
      alt: L(e, 'alt'),
      facts: [
        ...fact(t('info.tradition'), L(e, 'tradition')),
        ...fact(t('info.artisan'), L(e, 'artisan')),
        ...fact(t('info.region'), L(e, 'region')),
        ...fact(t('info.material'), L(e, 'material')),
        ...fact(t('info.technique'), L(e, 'technique')),
      ],
      paragraphs: L(e, 'description') ? [{ text: L(e, 'description')! }] : [],
      inspectId: e.id,
      inspectLabel: t('info.inspectBlock'),
      related: art ? { label: t('info.printsTextile', { title: L(art, 'title') ?? art.title }), selection: { kind: 'artwork', id: art.id } } : undefined,
    }
  }
  if (sel.kind === 'object') {
    const o = SCENE_OBJECTS.find((x) => x.id === sel.id)
    if (!o) return null
    return {
      kicker: t('info.installation'),
      title: L(o, 'title') ?? o.title,
      alt: L(o, 'alt'),
      facts: [],
      paragraphs: L(o, 'description') ? [{ text: L(o, 'description')! }] : [],
      inspectId: o.inspectable ? `object:${o.id}` : undefined,
      inspectLabel: t('info.inspect'),
      credit: o.credit,
    }
  }
  if (sel.kind === 'video') {
    const v = VIDEOS.find((x) => x.id === sel.id)
    if (!v) return null
    return {
      kicker: t('info.film'),
      title: L(v, 'title') ?? v.title,
      alt: L(v, 'alt'),
      facts: [],
      paragraphs: L(v, 'description') ? [{ text: L(v, 'description')! }] : [],
      image: filmFile(v.poster),
      videoId: v.id,
    }
  }
  const g = INFOGRAPHICS.find((x) => x.id === sel.id)
  if (!g) return null
  return {
    kicker: t('info.craftPanel', { n: L(g, 'kicker') ?? g.kicker }),
    title: L(g, 'title') ?? g.title,
    facts: [],
    paragraphs: L(g, 'body') ? [{ text: L(g, 'body')! }] : [],
    steps: loc(g, 'steps', lang),
  }
}

export function InfoPanel() {
  const selection = useMuseum((s) => s.selection)
  const select = useMuseum((s) => s.select)
  const inspect = useMuseum((s) => s.inspect)
  const entered = useMuseum((s) => s.phase === 'entered')
  const online = useMuseum((s) => s.online)

  // Keep the last item rendered while the panel slides out.
  const [shown, setShown] = useState<Selection | null>(selection)
  if (selection && (selection.kind !== shown?.kind || selection.id !== shown?.id)) setShown(selection)

  const [imgFailed, setImgFailed] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  /** What had the focus before the panel opened. */
  const before = useRef<HTMLElement | SVGElement | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLElement>(null)

  const closer = setting('works', 'closer')
  const t = useT()
  const lang = useLang()
  const vm = shown ? resolve(shown, t, lang) : null
  const open = entered && !!selection && !!vm
  const seeAlso = shown ? relatedTo(shown.kind, shown.id).filter((x) => itemSummary(x.kind, x.id)) : []
  const sale = shown ? setting('works', 'sale', workOf(shown.kind, shown.id)) : ''

  // A selection that resolves to nothing (item removed from the content, stale tour stop…)
  // would leave an invisible "open" panel that hides the joystick, map and prompts: drop it.
  useEffect(() => {
    if (selection && !resolve(selection)) select(null)
  }, [selection, select])
  const fav = useMuseum((s) => (shown ? s.favorites.includes(itemKey(shown.kind, shown.id)) : false))
  const [playing, setPlaying] = useVideoPlaying(vm?.videoId)

  useEffect(() => {
    if (!open) {
      // closed: the focus goes back to where it was, or to the walk
      const a = document.activeElement
      const inside = a instanceof HTMLElement && !!rootRef.current?.contains(a)
      const from = before.current
      before.current = null
      if (from?.isConnected && (inside || nothingFocused())) from.focus({ preventScroll: true })
      else if (inside) a.blur()
      return
    }
    bodyRef.current?.scrollTo({ top: 0 })
    // Focus without stealing keyboard walking: only when opened by keyboard users.
    const byKey = opened.byKey
    opened.byKey = false
    const a = document.activeElement
    if (!byKey && nothingFocused()) return
    if ((a instanceof HTMLElement || a instanceof SVGElement) && !nothingFocused() && !rootRef.current?.contains(a)) before.current = a
    closeRef.current?.focus({ preventScroll: true })
  }, [open, shown])

  return (
    <aside
      ref={rootRef}
      className={`ui-info${open ? ' is-open' : ''}`}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      aria-labelledby={vm ? 'ui-info-title' : undefined}
      role="dialog"
    >
      {vm && (
        <div className="ui-info__sheet ui-panel">
          <div className="ui-info__grip" aria-hidden="true" />
          <header className="ui-info__head">
            <div className="ui-kicker">{vm.kicker}</div>
            <h2 id="ui-info-title" className="ui-info__title">
              {vm.title}
            </h2>
            {online && shown && (
              <button
                type="button"
                className={`ui-icon-btn ui-info__fav${fav ? ' is-on' : ''}`}
                aria-pressed={fav}
                aria-label={fav ? t('info.favRemove') : t('info.favAdd')}
                data-tip={fav ? t('info.favSaved') : t('info.favAdd')}
                tabIndex={open ? 0 : -1}
                onClick={() => void toggleFavorite(shown.kind, shown.id)}
              >
                <IconHeart filled={fav} />
              </button>
            )}
            {shown && <ShareButton selection={shown} title={vm.title} tabIndex={open ? 0 : -1} />}
            <button
              ref={closeRef}
              type="button"
              className="ui-icon-btn ui-info__close"
              aria-label={t('info.close')}
              onClick={() => select(null)}
              tabIndex={open ? 0 : -1}
            >
              <IconClose />
            </button>
          </header>

          <div className="ui-info__body" ref={bodyRef}>
            <StaffEditLink selection={shown} tabIndex={open ? 0 : -1} />
            {vm.image && imgFailed !== vm.image && (
              <figure className="ui-info__thumb">
                <LargePicture key={vm.image} src={vm.image} alt={vm.alt ?? vm.title} loading="lazy" decoding="async" onError={() => setImgFailed(vm.image ?? null)} />
              </figure>
            )}

            {shown && <Listen selection={shown} title={vm.title} paragraphs={[...vm.paragraphs.map((p) => p.text), ...(vm.steps ?? [])]} open={open} />}

            {vm.facts.length > 0 && (
              <dl className="ui-info__facts">
                {vm.facts.map(([k, v]) => (
                  <FactRow key={k} k={k} v={v} />
                ))}
              </dl>
            )}

            {vm.paragraphs.map((p, i) => (
              <div key={i}>
                {p.heading && <div className="ui-kicker ui-info__section">{p.heading}</div>}
                <p className="ui-info__text">{p.text}</p>
              </div>
            ))}

            {vm.steps && vm.steps.length > 0 && (
              <>
                <div className="ui-kicker ui-info__section">{t('info.stages')}</div>
                <ol className="ui-info__steps">
                  {vm.steps.map((s, i) => (
                    <li key={s} data-n={numberIn(lang, i + 1)}>{s}</li>
                  ))}
                </ol>
              </>
            )}

            {vm.metadata && vm.metadata.length > 0 && (
              <>
                <div className="ui-kicker ui-info__section">{t('info.details')}</div>
                <dl className="ui-info__facts">
                  {vm.metadata.map(([k, v]) => (
                    <FactRow key={k} k={k} v={v} />
                  ))}
                </dl>
              </>
            )}

            {vm.related && (
              <button type="button" className="ui-info__link" tabIndex={open ? 0 : -1} onClick={() => select(vm.related!.selection)}>
                {vm.related.label} <span className="ui-onward" aria-hidden="true">→</span>
              </button>
            )}

            {vm.credit && (
              <p className="ui-info__credit">
                {t('info.model')}: {vm.credit.author} ·{' '}
                {/^https?:\/\//.test(vm.credit.source) ? (
                  <a href={vm.credit.source} target="_blank" rel="noopener noreferrer" tabIndex={open ? 0 : -1}>
                    {sourceLabel(vm.credit.source)}
                  </a>
                ) : (
                  vm.credit.source
                )}{' '}
                · {vm.credit.license}
              </p>
            )}

            {seeAlso.length > 0 && <div className="ui-kicker ui-info__section">{t('info.seeAlso')}</div>}
            {seeAlso.map((x) => (
              <button key={`${x.kind}:${x.id}`} type="button" className="ui-info__link" tabIndex={open ? 0 : -1} onClick={() => select(x)}>
                {itemTitle(x.kind, x.id, lang)} →
              </button>
            ))}
            {sale && (
              <a className="ui-btn ui-btn--ghost ui-links__btn" href={sale} target="_blank" rel="noopener noreferrer" tabIndex={open ? 0 : -1}>
                {t('info.buy')} {sale.startsWith('https:') ? '↗' : '→'}
              </a>
            )}

            <ItemLinks selection={shown} tabIndex={open ? 0 : -1} />
            <MakerCard selection={shown} tabIndex={open ? 0 : -1} />

            {online && shown && open && <CommentThread key={`${shown.kind}:${shown.id}`} item={shown} tabIndex={open ? 0 : -1} compact />}
          </div>

          {((closer && (vm.inspectId || vm.examineId)) || vm.videoId) && (
            <footer className="ui-info__foot">
              {closer && vm.examineId && (
                <button
                  type="button"
                  className="ui-btn"
                  tabIndex={open ? 0 : -1}
                  onClick={() => openExamine(vm.examineId!)}
                  title={t('info.examineTip')}
                >
                  <IconMagnifier />
                  {t('info.examine')}
                </button>
              )}
              {closer && vm.inspectId && (
                <button type="button" className="ui-btn" tabIndex={open ? 0 : -1} onClick={() => inspect(vm.inspectId!)}>
                  <IconCube />
                  {vm.inspectLabel ?? t('info.inspect')}
                </button>
              )}
              {vm.videoId && (
                <button
                  type="button"
                  className="ui-btn"
                  tabIndex={open ? 0 : -1}
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent(VIDEO_TOGGLE_EVENT, { detail: { id: vm.videoId } }))
                    // Optimistic until the screen reports its state (museum:video_state).
                    if (playing !== null) setPlaying(!playing)
                  }}
                >
                  {playing ? <IconPause /> : <IconPlay />}
                  {playing === null ? t('info.playPause') : playing ? t('info.pause') : t('info.play')}
                </button>
              )}
            </footer>
          )}
        </div>
      )}
    </aside>
  )
}

/** Magnifier for "Examine closely" (same hairline style as ./icons). */
function IconMagnifier() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5M8 10.5h5M10.5 8v5" />
    </svg>
  )
}

function sourceLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function FactRow({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  )
}
