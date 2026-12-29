/**
 * What of a picture stays in sight where the museum cuts it to a shape (settings.ts, `pictures.focus`): set for a file, by the
 * name it is stored under, so it holds wherever that picture hangs. With nothing set every cut is as it was made, and no style is
 * written. On the page the values are those it holds; pages the server makes give the rows they already have.
 */
import type { Row } from './reach'
import { held, settingIn, type Spot } from './settings'

/** The name a picture is stored under: the last part of its address. */
const nameOf = (url: string) => url.split(/[?#]/, 1)[0].split('/').pop()!

function spotOf(url: string | null | undefined, rows: readonly Row[]): Spot | null {
  if (!url || !rows.length) return null
  return settingIn(rows, 'pictures', 'focus', { work: { type: 'files', id: nameOf(url) } })
}
/** For `object-position`, like "37% 20%"; undefined: as made. */
export function focusOf(url: string | null | undefined, rows: readonly Row[] = held()): string | undefined {
  return spotOf(url, rows)?.map((v) => `${Math.round(v * 1000) / 10}%`).join(' ')
}
/** For the tag of a picture that is cut by the page: {...cropped(url)}. Nothing at all when nothing is set. */
export function cropped(url: string | null | undefined, rows?: readonly Row[]): { style?: { objectPosition: string } } {
  const at = focusOf(url, rows)
  return at ? { style: { objectPosition: at } } : {}
}
/** How much of what is cut away lies to the left and above, for pictures that are drawn: the middle when nothing is set. */
export const cutAt = (url: string | null | undefined): Spot => spotOf(url, held()) ?? [0.5, 0.5]
