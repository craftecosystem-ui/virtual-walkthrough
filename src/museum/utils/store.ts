/**
 * The museum's large files (pictures of the works, models, films) lie in its own store as well, behind a CDN that brings them several
 * times faster than the site's host. They are asked for there first; whatever is wrong there, the site has the same file.
 * scripts/deploy/files.mjs sends them and writes the address of this build's own folder into the build (next.config.ts); the folder's
 * name is a hash of all that lies in it, so a build never meets the files of another. Without it everything comes from the site.
 */

/** What lies in the store, by its address on the site. Small things, and what the pages show without the museum, stay with the site. */
export const LARGE = /^\/(?:artworks\/[\w.-]+\.(?:webp|jpg)|models\/(?:opt\/cc0|team)\/[\w-]+\.glb|videos\/[\w-]+\.(?:webm|jpg))$/

/** So long nothing more is asked of a store that did not answer, in milliseconds. */
const REST = 300_000
/** Without a byte from the store for so many milliseconds, of all that was asked for there, it counts as not answering. */
export const PATIENCE = 5000
/** So many downloads that broke off, one after another and none whole in between, and the store counts as away. */
const BROKEN = 3

export class Store {
  private at: string
  private now: () => number
  private until = -Infinity
  /** How often something came from there. */
  private heard = 0
  private heardAtLoss = 0
  private broken = 0
  constructor(at: string, now: () => number = () => performance.now()) {
    this.at = at
    this.now = now
  }
  /** The address to try first, or null if that is the site's own. */
  of(url: string): string | null {
    if (!this.at || this.now() < this.until) return null
    const path = url.split('?')[0]
    return LARGE.test(path) ? this.at + path : null
  }
  /**
   * It could not be had there. `status`: what was answered, 0 for a download that failed. The store itself is away, and nobody else waits
   * for it, if it says so, or nothing came from there since the last failure. One that broke off while others arrive is only that one.
   */
  lost(status: number) {
    if (status && status < 500) return
    const alive = this.heard !== this.heardAtLoss
    this.heardAtLoss = this.heard
    if (status || !alive || ++this.broken >= BROKEN) this.rest()
  }
  /** Nothing is asked there for a while. */
  rest() {
    this.broken = 0
    this.until = this.now() + REST
  }
  /** A file came whole. */
  whole() {
    this.broken = 0
  }
  /** Something came from there. */
  came() {
    this.heard++
  }
  /**
   * Calls `mute` once nothing at all has come from there for as long as one has patience. Counted in the page's own beats: while the page
   * stood still nothing could be heard, and that is not the store's fault. `waits`: whether there is anything to wait for just now.
   */
  listen(mute: () => void, waits: () => boolean = () => true, beat = 250) {
    let quiet = 0
    let heard = this.heard
    const bell = setInterval(() => {
      if (this.heard !== heard || !waits()) quiet = 0
      else quiet += beat
      heard = this.heard
      if (quiet > PATIENCE) {
        clearInterval(bell)
        mute()
      }
    }, beat)
    return () => clearInterval(bell)
  }
}

export const store = new Store(process.env.NEXT_PUBLIC_FILES ?? '')
/** The store's host, for the page to join it before the museum asks for anything. */
export const storeHost = /^https?:\/\/[^/]+/.exec(process.env.NEXT_PUBLIC_FILES ?? '')?.[0]

/** The whole file from the store, or null: then the site is asked. */
export async function fromStore(url: string, from: Store = store, get: typeof fetch = fetch): Promise<Blob | null> {
  const first = from.of(url)
  if (!first) return null
  const stop = new AbortController()
  let still = () => {}
  // a download that does not listen to its signal is left behind all the same
  const over = new Promise<never>((_, no) => {
    still = from.listen(() => {
      from.rest()
      no(new Error('silent'))
      stop.abort()
    })
  })
  over.catch(() => {})
  try {
    const r = await Promise.race([get(first, { signal: stop.signal, credentials: 'omit' }), over])
    from.came()
    if (!r.ok || !r.body) {
      void r.body?.cancel().catch(() => {})
      from.lost(r.status)
      return null
    }
    const parts: BlobPart[] = []
    const reader = r.body.getReader()
    let size = 0
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), over])
      if (done) break
      from.came()
      parts.push(value as Uint8Array<ArrayBuffer>)
      size += value.length
    }
    if (size < Number(r.headers.get('content-length') ?? 0)) throw new Error('broke off')
    from.whole()
    return new Blob(parts, { type: r.headers.get('content-type') ?? '' })
  } catch {
    // silent: it rests already
    if (!stop.signal.aborted) from.lost(0)
    return null
  } finally {
    still()
  }
}

/** Gives a film its address: the store's, and from where it broke off or went silent the site's. The answer says whether there was another one left. */
export function filmFrom(film: HTMLVideoElement, url: string, from: Store = store): () => boolean {
  const first = from.of(url)
  film.src = first ?? url
  if (!first) return () => false
  let onStore = true
  let came = false
  film.addEventListener('progress', () => {
    came = true
    if (onStore) from.came() // a film that fills the line is a sign of life for the pictures that wait behind it
  })
  const toSite = () => {
    if (!onStore) return false
    onStore = false
    still()
    const at = film.currentTime
    const played = !film.paused
    film.src = url
    if (at) film.addEventListener('loadedmetadata', () => (film.currentTime = at), { once: true })
    if (played) film.play().catch(() => {})
    return true
  }
  const still = from.listen(toSite, () => {
    if (came) return (came = false)
    // for its first picture, or for the next while it plays
    return film.readyState === 0 ? film.networkState === 2 : !film.paused && film.readyState < 3
  })
  return toSite
}
