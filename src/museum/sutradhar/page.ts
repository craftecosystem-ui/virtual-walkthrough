/**
 * What a page does that Sutradhar opened with `?review` or `?preview` (switches.ts). Loaded only then.
 *
 * Messages, all `{ sutradhar: 1, … }`, to and from the one address the build names:
 *   from here   { type: 'ready', museum }                      once the page listens, and in answer to 'hello'
 *               { type: 'look' | 'point', id?, museum, at }    `at` = View below; 'look' answers a request, 'point' is the
 *                                                              button "Point at this" in the page
 *               { type: 'escape', museum }                     Escape was pressed and the museum had nothing to close
 *   to here     { type: 'hello' }   { type: 'look', id? }
 */
import { SITE } from '../../site'
import { zoneAt } from '../config/layout'
import type { Switches } from './switches'

/** Fits Sutradhar's PointBody: room, place, look, hour, quality, record, picture. */
export interface View {
  room: string
  /** Where the visitor stands, metres: [x, 0, z]. On a balcony it is the point of the floor below. */
  place: [number, number, number]
  /** Degrees; heading 0 north, 90 east. */
  look: { yawDeg: number; pitchDeg: number }
  hour: string | null
  quality: string | null
  record: { type: string; id: string } | null
  /** JPEG as data:, or null when none could be taken. */
  picture: string | null
}
interface Handles {
  __museum?: { visitor: { x: number; z: number; yaw: number; pitch: number }; store: { getState(): { timeOfDay?: string; tier?: string; selection?: { kind: string; id: string } | null } } }
  __photo?: { grabFrame?: () => Promise<HTMLCanvasElement | null> }
}
const WIDEST = 1280
const deg = (r: number) => Math.round((r * 1800) / Math.PI) / 10
const cm = (m: number) => Math.round(m * 100) / 100

async function picture(w: Handles): Promise<string | null> {
  try {
    // a page that is not in view draws no frame: do not wait for ever
    const frame = await Promise.race([w.__photo?.grabFrame?.() ?? null, new Promise<null>((r) => setTimeout(() => r(null), 20_000))])
    if (!frame) return null
    const k = Math.min(1, WIDEST / Math.max(frame.width, frame.height))
    const small = document.createElement('canvas')
    small.width = Math.round(frame.width * k)
    small.height = Math.round(frame.height * k)
    small.getContext('2d')!.drawImage(frame, 0, 0, small.width, small.height)
    const url = small.toDataURL('image/jpeg', 0.85)
    return url.startsWith('data:image/jpeg') ? url : null
  } catch {
    return null
  }
}
/** null: the visitor is not in the museum yet. */
export async function viewOf(w: Handles): Promise<View | null> {
  const m = w.__museum
  if (!m) return null
  const { x, z, yaw, pitch } = m.visitor
  const s = m.store.getState()
  const heading = deg(-yaw) % 360
  return {
    room: zoneAt(x, z)?.id ?? '',
    place: [cm(x), 0, cm(z)],
    look: { yawDeg: heading < 0 ? cm(heading + 360) : heading + 0, pitchDeg: deg(pitch) },
    hour: s.timeOfDay ?? null,
    quality: s.tier ?? null,
    record: s.selection ? { type: `${s.selection.kind}s`, id: s.selection.id } : null,
    picture: await picture(w),
  }
}

/** Has the museum something of its own that Escape closes? Asked before its own listeners have closed it. A closed panel may stay in the page, inert. */
const HOLDS = 'dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"]'
export function holdsEscape(d: Document): boolean {
  return !!(d.pointerLockElement || d.fullscreenElement) || [...d.querySelectorAll(HOLDS)].some((x) => !x.closest('[inert], [aria-hidden="true"]') && x.getClientRects().length > 0)
}
const typesIn = (x: EventTarget | null) => x instanceof Element && !!x.closest('input, textarea, select, [contenteditable]')
/** Escape with nothing left to close here is for the page around: it makes its window small again. */
function escapes(say: (m: object) => void) {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat || typesIn(e.target) || holdsEscape(document)) return
    // the museum's own listeners come after this one; those that used the key say so
    setTimeout(() => { if (!e.defaultPrevented) say({ type: 'escape' }) }, 0)
  }, true)
}

function review(origin: string) {
  const say = (m: object) => window.parent.postMessage({ sutradhar: 1, museum: SITE.id, ...m }, origin)
  const send = async (type: 'look' | 'point', id?: unknown) => say({ type, ...(typeof id === 'string' ? { id: id.slice(0, 100) } : {}), at: await viewOf(window as unknown as Handles) })
  window.addEventListener('message', (e) => {
    if (e.origin !== origin || e.source !== window.parent || e.data?.sutradhar !== 1) return
    if (e.data.type === 'hello') say({ type: 'ready' })
    else if (e.data.type === 'look') void send('look', e.data.id)
  })
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = 'Point at this'
  b.onclick = () => void send('point')
  // the museum's own style sheet speaks for its own buttons, not for this one
  b.style.cssText = 'flex:none;min-height:36px;padding:6px 12px;border:0;border-radius:4px;background:#fff;color:#15171c;font:inherit;white-space:nowrap;cursor:pointer'
  bar().append(b)
  escapes(say)
  say({ type: 'ready' })
}

/** Drafts are shown, never saved: whatever is pressed in this page, nothing is written to the museum. */
export function refuseWrites(w: Pick<Window & typeof globalThis, 'fetch' | 'location'> & { navigator: Pick<Navigator, 'sendBeacon'> }) {
  const real = w.fetch.bind(w)
  const ours = (u: string) => {
    const at = new URL(u, w.location.href)
    return at.origin === w.location.origin && at.pathname.startsWith('/api/')
  }
  w.fetch = (input, init) => {
    const asked = typeof input === 'object' && 'method' in input ? input : null
    const method = (init?.method ?? asked?.method ?? 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD' && ours(asked ? asked.url : String(input))) {
      return Promise.resolve(new Response(JSON.stringify({ error: 'This page shows drafts. Nothing is saved from here.' }), { status: 403, headers: { 'content-type': 'application/json' } }))
    }
    return real(input, init)
  }
  const beacon = w.navigator.sendBeacon?.bind(w.navigator)
  if (beacon) w.navigator.sendBeacon = (u, data) => ours(String(u)) || beacon(u, data)
}

let line: HTMLElement | null = null
function bar(): HTMLElement {
  if (line) return line
  line = document.createElement('div')
  line.setAttribute('role', 'status')
  line.lang = 'en'
  line.style.cssText = 'position:fixed;top:76px;left:50%;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;transform:translateX(-50%);z-index:2147483000;display:flex;gap:12px;align-items:center;padding:8px 14px;border-radius:6px;background:#15171c;color:#fff;font:600 14px/1.4 system-ui,sans-serif'
  document.body.append(line)
  return line
}

/** Before the content is asked for. */
export function begin(s: Switches) {
  if (s.preview) refuseWrites(window)
  if (s.review) review(s.origin)
}
/** The address of the content, with the drafts asked for. */
export const ask = (s: Switches, url: string) => (s.preview ? `${url}${url.includes('?') ? '&' : '?'}preview=${encodeURIComponent(s.preview)}` : url)
/** Says which of the two one looks at; never drafts taken for the museum, nor the museum for drafts. */
export function tell(s: Switches, answer: unknown) {
  if (!s.preview) return
  const words = document.createElement('span')
  words.textContent = answer === 'drafts' ? 'Drafts. Visitors do not see this yet.' : 'The drafts cannot be shown, so this is the museum as visitors see it. Open it from Sutradhar again.'
  bar().prepend(words)
}
