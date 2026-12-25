/**
 * "Listen" at a work: its recording in the visitor's language, or else the device's voice reading the panel. The button is
 * there when the work has a recording, and at every work when the curators want that (sutradhar/settings.ts `works.listen`).
 * A guided tour holds still meanwhile; closing the panel, another work or another language ends it.
 */
import { useEffect, useRef, useState } from 'react'
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import { useLang, useT, type Lang } from '../i18n'
import { setting } from '../sutradhar/settings'
import { narrationSupported, readAloud, tour, useTour } from '../tour/engine'
import type { Selection } from '../state/store'
import { IconNarration, IconPause } from './icons'

const LISTS = { artwork: ARTWORKS, exhibit: EXHIBITS, infographic: INFOGRAPHICS, video: VIDEOS, object: SCENE_OBJECTS }
interface Work { id: string; narrationAudio?: Partial<Record<Lang, string>>; i18n?: Partial<Record<Lang, unknown>> }
/** The recording, and the language of what is heard: a work without a translation is shown in English, and read so too. */
function spoken(s: Selection, lang: Lang): { url: string | undefined; as: Lang } {
  const work = (LISTS[s.kind] as Work[]).find((x) => x.id === s.id), own = work?.narrationAudio?.[lang]
  if (own || lang === 'en' || work?.i18n?.[lang]) return { url: own, as: lang }
  return { url: work?.narrationAudio?.en, as: 'en' }
}

export function Listen({ selection, title, paragraphs, open }: { selection: Selection; title: string; paragraphs: string[]; open: boolean }) {
  const t = useT()
  const lang = useLang()
  const [on, setOn] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  const { url, as } = spoken(selection, lang)
  const key = `${selection.kind}:${selection.id}:${lang}:${open}`
  useEffect(
    () => () => {
      stop.current?.()
      stop.current = null
      setOn(false)
    },
    [key],
  )
  if (!url && !(setting('works', 'listen') && narrationSupported() && paragraphs.length)) return null
  const start = () => {
    if (useTour.getState().active && !useTour.getState().paused) tour.pause()
    setOn(true)
    stop.current = readAloud([title, ...paragraphs], as, url, () => {
      stop.current = null
      setOn(false)
    })
  }
  const end = () => {
    stop.current?.()
    stop.current = null
    setOn(false)
  }
  return (
    <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm ui-info__listen" aria-pressed={on} tabIndex={open ? 0 : -1} onClick={on ? end : start}>
      {on ? <IconPause /> : <IconNarration />}
      {on ? t('info.listenStop') : t('info.listen')}
    </button>
  )
}
