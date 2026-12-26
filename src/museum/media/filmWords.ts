import { EXHIBITION_TITLE } from '../config/infographics'
import type { VideoConfig } from '../config/videos'
import { loc, translate, type Lang } from '../i18n/core'

type Ground = 'light' | 'dark'
type Span = readonly [from: number, to: number, fade: number]

interface OwnFilm {
  still: number
  first: Span
  last: Span
  grounds: readonly [Ground, Ground]
  printed: readonly [number, number]
  says: 'exhibition' | 'part' | 'whole'
}

const OWN_FILMS: Readonly<Record<string, OwnFilm>> = {
  '/videos/welcome-film.webm': { still: 3.2, first: [1, 8, 1.4], last: [23.5, 29.2, 1.2], grounds: ['light', 'light'], printed: [1, 1], says: 'exhibition' },
  '/videos/theatre-film.webm': { still: 2.8, first: [0.6, 3.6, 0.8], last: [30.2, 35.2, 1.2], grounds: ['dark', 'dark'], printed: [1, 1], says: 'whole' },
  '/videos/process-film-1.webm': { still: 19, first: [0.4, 3.6, 0.9], last: [21.2, 25.4, 1], grounds: ['light', 'light'], printed: [0, 0.53], says: 'part' },
  '/videos/process-film-2.webm': { still: 14, first: [0.4, 3.8, 0.9], last: [21.2, 25.4, 1], grounds: ['light', 'dark'], printed: [0, 1], says: 'part' },
}
const CUT = '2'
const OWN_FILES = new Set(Object.keys(OWN_FILMS).flatMap((f) => [f, f.replace(/webm$/, 'jpg')]))

export function filmFile(url: string): string
export function filmFile(url: string | undefined): string | undefined
export function filmFile(url: string | undefined) {
  return url && OWN_FILES.has(url) ? `${url}?cut=${CUT}` : url
}

export interface FilmCard {
  title: string
  line: string
  note?: string
  ground: Ground
  printed: number
}

export interface FilmWords {
  still: number
  spans: readonly [Span, Span]
  cards: readonly [FilmCard, FilmCard]
}

export function filmWords(cfg: VideoConfig, lang: Lang): FilmWords | null {
  const film = cfg.kind === 'portrait' ? undefined : OWN_FILMS[cfg.src]
  if (!film) return null
  const name = loc(cfg, 'title', lang) ?? cfg.title
  const [head, ...rest] = name.split(' — ')
  const tail = rest.join(' — ')
  const first =
    film.says === 'exhibition'
      ? { title: loc(EXHIBITION_TITLE, 'title', lang) ?? EXHIBITION_TITLE.title, line: name }
      : film.says === 'part' && tail
        ? { title: tail, line: head }
        : { title: head, line: tail }
  const says = loc(cfg, 'description', lang) ?? ''
  const note = translate(lang, 'film.placeholder')
  return { still: film.still, spans: [film.first, film.last], cards: [{ ...first, note, ground: film.grounds[0], printed: film.printed[0] }, { title: name, line: says.length <= 90 ? says : '', note, ground: film.grounds[1], printed: film.printed[1] }] }
}

const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x))
  return k * k * (3 - 2 * k)
}

export const shownAt = ([from, to, fade]: Span, t: number) => smooth((t - from) / fade) * smooth((to - t) / fade)
