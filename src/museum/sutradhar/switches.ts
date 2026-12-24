/**
 * Sutradhar, the museums' common office, may show this museum in its own window: `?review` answers it with the visitor's
 * place, look and picture, `?preview=<signed>` shows drafts. Both are off for everybody unless the build names Sutradhar's
 * exact address, and then on only in a page opened with one of them. This file is all a visitor downloads of it.
 *
 *   NEXT_PUBLIC_SUTRADHAR_ORIGIN   https://<host>, nothing behind it (read at build time; next.config.ts reads it too)
 *
 * Clay's older `?review` (content/review.ts, names for curators) is another thing and stays as it is.
 */
export interface Switches {
  origin: string
  review: boolean
  preview: string | null
}
/** The same rule as in next.config.ts: an origin and nothing else, https except on one's own computer. */
export const EXACT = /^(https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?|http:\/\/localhost(:\d+)?)$/

export function switchesOf(origin: string | undefined, search: string, framed: boolean): Switches | null {
  if (!origin || !EXACT.test(origin)) return null
  const q = new URLSearchParams(search)
  const review = framed && q.has('review')
  const preview = q.get('preview') || null
  return review || preview ? { origin, review, preview } : null
}
export const switches = () => switchesOf(process.env.NEXT_PUBLIC_SUTRADHAR_ORIGIN, window.location.search, window.parent !== window)
