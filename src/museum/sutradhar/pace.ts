/**
 * How fast each room runs, for Sutradhar (POST /sutradhar/api/v1/museums/<id>/pace). One visit in ten measures, each room once
 * at most: for ten seconds the time between two pictures, of which one middle number is sent: { room, tier, ms }. No id, no
 * place, no device, no cookie, and nothing at all for who asks not to be tracked. Without /sutradhar on this site it is off.
 *
 * While the visitor walks a picture costs one number written into a list that is already there; what is left is done when idle.
 */
import { SITE } from '../../site'
import { OFFICE } from '../office'
import { switches } from './switches'

export interface Here { room: string; tier: string }
const ONE_IN = 10
const SETTLE = 3000, SPAN = 10_000, FEWEST = 10, MOST = 3000
/** For the whole page, also when the museum in it is loaded again. */
const had = new Set<string>()
let chosen: boolean | null = null

/** The middle one, to a tenth; null where it would be refused or says nothing. */
export function middleOf(gaps: ArrayLike<number>): number | null {
  if (gaps.length < FEWEST) return null
  const l = Float64Array.from(gaps).sort(), ms = Math.round(l[l.length >> 1] * 10) / 10
  return ms >= 2 && ms <= 1000 ? ms : null
}
/** May this browser be measured at all? */
export function mayMeasure(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean }, search: string, office: string | null, opened: boolean): boolean {
  return !!office && !opened && nav.doNotTrack !== '1' && !nav.globalPrivacyControl && !new URLSearchParams(search).has('noanalytics')
}

/** `here`: the room and the picture quality, or null while the visitor does not walk. Returns how to stop. */
export function startPace(here: () => Here | null): () => void {
  if (!mayMeasure(navigator as never, location.search, OFFICE, !!switches())) return () => {}
  chosen ??= crypto.getRandomValues(new Uint8Array(1))[0] % ONE_IN === 0
  if (!chosen) return () => {}
  const gaps = new Float32Array(MOST)
  let n = 0, last = 0, raf = 0, room = '', tier = '', since = 0, off = false
  const drop = () => { cancelAnimationFrame(raf); raf = 0; room = '' }
  const step = (t: number) => {
    if (last && n < MOST) gaps[n++] = t - last
    last = t
    raf = requestAnimationFrame(step)
  }
  const send = (r: string, q: string, count: number) => {
    const ms = off ? null : middleOf(gaps.subarray(0, count))
    if (ms !== null) navigator.sendBeacon?.(`${OFFICE}/api/v1/museums/${SITE.id}/pace`, JSON.stringify({ room: r, tier: q, ms }))
  }
  const look = () => {
    const h = document.visibilityState === 'visible' ? here() : null, now = performance.now()
    if (!h || h.room !== room || h.tier !== tier) {
      drop()
      if (h && !had.has(h.room)) { room = h.room; tier = h.tier; since = now }
      return
    }
    // the first seconds in a room are those of its loading
    if (!raf) { if (now - since >= SETTLE) { n = last = 0; since = now; raf = requestAnimationFrame(step) } return }
    if (now - since < SPAN) return
    const [r, q, count] = [room, tier, n]
    drop(); had.add(r)
    if ('requestIdleCallback' in window) requestIdleCallback(() => send(r, q, count), { timeout: 2000 })
    else setTimeout(() => send(r, q, count), 0)
  }
  const hidden = () => { if (document.visibilityState !== 'visible') drop() }
  const timer = setInterval(look, 1000)
  document.addEventListener('visibilitychange', hidden)
  return () => { off = true; drop(); clearInterval(timer); document.removeEventListener('visibilitychange', hidden) }
}
