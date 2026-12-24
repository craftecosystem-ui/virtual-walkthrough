/**
 * Sutradhar, the museums' common office, may show this museum in its own window: `?review` answers it with the visitor's
 * place, look and picture, `?preview=<signed>` shows drafts. Both are off for everybody unless the build names Sutradhar's
 * exact address, and then on only in a page opened with one of them. This file is all a visitor downloads of it.
 *
 *   NEXT_PUBLIC_SUTRADHAR_ORIGIN   https://<host>, nothing behind it (read at build time; next.config.ts reads it too)
 *
 * Sutradhar under /sutradhar of this very site (museum/office.ts) may do the same: then the address is this site's own.
 *
 * Clay's older `?review` (content/review.ts, names for curators) is another thing and stays as it is.
 */
import { OFFICE } from '../office'

export interface Switches {
  origin: string
  review: boolean
  preview: string | null
}
/** The same rule as in next.config.ts: an origin and nothing else, https except on one's own computer. */
export const EXACT = /^(https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?|http:\/\/localhost(:\d+)?)$/

/** `own`: this site's address, when it is Sutradhar here that asks. */
export function switchesOf(named: string | undefined, search: string, framed: boolean, own: string | null = null): Switches | null {
  const origin = own ?? (named && EXACT.test(named) ? named : null)
  if (!origin) return null
  const q = new URLSearchParams(search)
  const review = framed && q.has('review')
  const preview = q.get('preview') || null
  return review || preview ? { origin, review, preview } : null
}
/** Is the page around this one Sutradhar of this same site? A page of another address does not let itself be asked. */
export function officeAround(w: Pick<Window, 'parent' | 'location'>, office: string | null): boolean {
  if (!office) return false
  try {
    const { origin, pathname } = w.parent.location
    return origin === w.location.origin && (pathname === office || pathname.startsWith(`${office}/`))
  } catch {
    return false
  }
}
export function switches(): Switches | null {
  const framed = window.parent !== window
  const own = OFFICE && (framed ? officeAround(window, OFFICE) : true) ? window.location.origin : null
  return switchesOf(process.env.NEXT_PUBLIC_SUTRADHAR_ORIGIN, window.location.search, framed, own)
}
