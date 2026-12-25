/** What stands on the home page (app/page.tsx): its sections, cards and pictures. Its words are in i18n/more/home.ts. Curators choose and order all of it in Sutradhar. */
import type { home } from '../i18n/more/home'

type SpaceId = keyof typeof home extends infer K ? (K extends `home.space.${infer I}` ? (I extends `${string}.text` ? never : I) : never) : never

export const NAV = ['about', 'spaces', 'experience', 'visit', 'access'] as const

/** Their names and lines are `home.space.<id>` in ../i18n/more/home.ts. */
export const SPACES: { id: SpaceId; image: string; wide?: boolean }[] = [
  { id: 'atrium', image: 'atrium.jpg', wide: true },
  { id: 'reveal', image: 'court.jpg', wide: true },
  { id: 'passage', image: 'passage.jpg' },
  { id: 'gallery-a', image: 'gallery.jpg' },
  { id: 'gallery-d', image: 'gallery-d.jpg' },
  { id: 'theatre', image: 'theatre.jpg' },
  { id: 'workshop', image: 'workshop.jpg', wide: true },
  { id: 'courtyard', image: 'courtyard.jpg', wide: true },
]

export interface Feature {
  id: 'tour' | 'studio' | 'info' | 'examine' | 'inspect' | 'light' | 'theatre' | 'photo'
  image: string
  /** Second image, revealed diagonally (used for the time-of-day pair). */
  pair?: { image: string; labels: ['time.golden', 'time.night'] }
  large?: boolean
  link?: { href: string; label: 'home.exp.tour' | 'home.exp.studio' }
}

/** Their titles and texts are `home.feature.<id>` in ../i18n/more/home.ts. */
export const FEATURES: Feature[] = [
  { id: 'tour', image: 'f-tour.jpg', large: true, link: { href: '/gallery?autostart&tour', label: 'home.exp.tour' } },
  { id: 'studio', image: 'f-studio.jpg', large: true, link: { href: '/gallery#object=print-studio', label: 'home.exp.studio' } },
  { id: 'info', image: 'f-info.jpg' },
  { id: 'examine', image: 'f-examine.jpg' },
  { id: 'inspect', image: 'f-inspect.jpg' },
  { id: 'light', image: 'f-golden.jpg', pair: { image: 'f-night.jpg', labels: ['time.golden', 'time.night'] } },
  { id: 'theatre', image: 'f-theatre.jpg' },
  { id: 'photo', image: 'f-photo.jpg' },
]

/** Sections below the picture at the top, in their order. */
export const SECTIONS = [['about', 'The exhibition'], ['exhibitions', 'Exhibitions'], ['spaces', 'Rooms'], ['experience', 'What one can do'], ['visit', 'How to visit'], ['access', 'For everyone'], ['partners', 'Presented by'], ['closing', 'The last picture']] as const
