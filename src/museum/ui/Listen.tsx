/**
 * "Listen" at a work: its recording in the visitor's language, or else the device's voice reading the panel. The button is
 * there when the work has a recording, and at every work when the curators want that (sutradhar/settings.ts `works.listen`)
 * and the device has a voice for the language (ui/voice.ts).
 * A guided tour holds still meanwhile; closing the panel, another work or another language ends it.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import { useLang, useT, type Lang } from '../i18n'
import { setting } from '../sutradhar/settings'
import { workOf } from '../sutradhar/works'
import { readAloud, tour, useTour } from '../tour/engine'
import type { Selection } from '../state/store'
import { IconNarration, IconPause } from './icons'
import { hasVoice, onVoices } from './voice'

const LISTS = { artwork: ARTWORKS, exhibit: EXHIBITS, infographic: INFOGRAPHICS, video: VIDEOS, object: SCENE_OBJECTS }
type Work = { id: string; narrationAudio?: Partial<Record<Lang, string>> } & Partial<Record<'title' | 'description' | 'context' | 'body', string>> & { steps?: string[] }
/** The recording, and each text with the language it is in: what has no translation is shown in English, and read so too. */
function spoken(s: Selection, lang: Lang, title: string, paragraphs: string[]): { url: string | undefined; texts: { text: string; as: Lang }[] } {
  const work = (LISTS[s.kind] as Work[]).find((x) => x.id === s.id)
  const english = new Set([work?.title, work?.description, work?.context, work?.body, ...(work?.steps ?? [])])
  const texts = [title, ...paragraphs].map((text) => ({ text, as: english.has(text) ? 'en' as const : lang }))
  const own = setting('works', 'spoken', { ...workOf(s.kind, s.id), lang }) || work?.narrationAudio?.[lang]
  return { url: own ?? (texts.slice(1).every((x) => x.as === 'en') ? work?.narrationAudio?.en : undefined), texts }
}

export function Listen({ selection, title, paragraphs, open }: { selection: Selection; title: string; paragraphs: string[]; open: boolean }) {
  const t = useT()
  const lang = useLang()
  const [on, setOn] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  const { url, texts } = spoken(selection, lang, title, paragraphs)
  const voiced = useSyncExternalStore(onVoices, () => texts.slice(1).some((x) => hasVoice(x.as)), () => false)
  const key = `${selection.kind}:${selection.id}:${lang}:${open}`
  useEffect(
    () => () => {
      stop.current?.()
      stop.current = null
      setOn(false)
    },
    [key],
  )
  if (!url && !(setting('works', 'listen') && voiced)) return null
  const start = () => {
    if (useTour.getState().active && !useTour.getState().paused) tour.pause()
    setOn(true)
    stop.current = readAloud(texts, url, () => {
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
