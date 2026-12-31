/**
 * The museum's large files (pictures of the works, models, films) lie in its own store as well, behind a CDN that brings them several
 * times faster than the site's host. They are asked for there first; whatever is wrong there, the site has the same file.
 * scripts/deploy/files.mjs sends them and writes the address of this build's own folder into the build (next.config.ts); the folder's
 * name is a hash of all that lies in it, so a build never meets the files of another. Without it everything comes from the site.
 */

/** What lies in the store, by its address on the site. Small things, and what the pages show without the museum, stay with the site. */
export const LARGE = /^\/(?:artworks\/[\w.-]+\.(?:webp|jpg)|models\/(?:opt\/cc0|team)\/[\w-]+\.glb|videos\/[\w-]+\.(?:webm|jpg))$/

/** So long nothing more is asked of a store that is away, in milliseconds. */
const REST = 300_000
/** Without a byte from the store for so many milliseconds, of all that was asked for there, it is asked whether it is still there. */
export const PATIENCE = 3000
/** So long it may take to say so. On a slow line the answer waits behind what is on its way. */
const PROBE = 8000
/** Nothing at all came from the store for so long although it says that it is there: what was asked for is stuck, and is fetched from the site. */
export const STUCK = 60_000
/** The same for one download while others arrive. On a slow line it only waits for its turn, but no turn takes so long. */
export const ALONE = 180_000
/** So many downloads that broke off, one after another and none whole in between, and the store counts as away. */
const BROKEN = 3
/** So many files at a time on a slow line, where each of forty would wait half a minute for its first byte. On a quick one all are asked
 *  for at once: while the page is busy building the rooms, nobody would hand on a place that became free. */
export const AT_ONCE = 8
/** Slower than this is a slow line, in megabits a second. */
const SLOW = 8

/** How quickly the page's own files came, in megabits a second; null if too little came over the line to say. */
export function lineSpeed(files: Pick<PerformanceResourceTiming, 'transferSize' | 'responseStart' | 'responseEnd'>[]): number | null {
  let bytes = 0
  let busy = 0
  let end = 0
  for (const f of files.filter((f) => f.transferSize > 0 && f.responseStart > 0).sort((a, b) => a.responseStart - b.responseStart)) {
    bytes += f.transferSize
    busy += Math.max(0, f.responseEnd - Math.max(end, f.responseStart))
    end = Math.max(end, f.responseEnd)
  }
  return bytes < 200_000 ? null : (bytes * 8) / 1000 / Math.max(busy, 1)
}
/**
 * So many at a time until the museum is there. While it sets its rooms up the page stands still, for twenty seconds on a weak machine, and
 * nobody hands on a place that became free: enough has to be under way to fill the line for longer than that. But no more than come within half a minute or so, or the last ones
 * would count as stuck.
 */
export const forOpening = (speed: number) => Math.min(24, Math.max(AT_ONCE, Math.round(speed * 10)))
function atOnce(): [number, number] {
  const speed = typeof performance === 'undefined' || !performance.getEntriesByType ? null : lineSpeed(performance.getEntriesByType('resource') as PerformanceResourceTiming[])
  return speed !== null && speed < SLOW ? [forOpening(speed), AT_ONCE] : [Infinity, Infinity]
}
const BEAT = 250

/** A download from the store: whether anything of it is here, and how it is let go, to be asked for again later. */
interface Flight {
  url: string
  begun: boolean
  leave: () => void
}

export class Store {
  private at: string
  private now: () => number
  private get: typeof fetch
  private until = -Infinity
  /** How often something came from there. */
  private heard = 0
  private broken = 0
  private asking: Promise<boolean> | null = null
  private running = 0
  /** What has a place just now, by address. */
  private busy = new Set<{ url: string }>()
  /** How many at a time: until the museum is there, and afterwards. */
  private places: [number, number] | null
  private opened = false
  private queue: { url: string; go: () => void }[] = []
  /** The lower, the sooner (order.ts); 0 is needed now. */
  rank: (url: string) => number = () => 0
  private flights = new Set<Flight>()
  /** Films: they wait until nothing else is on its way. */
  private behind: (() => void)[] = []
  constructor(at: string, now: () => number = () => performance.now(), get: typeof fetch = (...a) => fetch(...a), places: [number, number] | null = null) {
    this.places = places
    this.at = at
    this.now = now
    this.get = get
  }
  /** The address to try first, or null if that is the site's own. */
  of(url: string): string | null {
    if (!this.at || this.away) return null
    const path = url.split('?')[0]
    return LARGE.test(path) ? this.at + path : null
  }
  /** Waits for a place, of which there are few on a slow line; the answer gives it back. */
  async place(url = ''): Promise<() => void> {
    this.places ??= atOnce()
    const mine = { url }
    const begin = () => {
      this.running++
      this.busy.add(mine)
    }
    if (this.running >= this.places[+this.opened] || this.waits(this.rank(url))) await new Promise<void>((go) => this.queue.push({ url, go: () => (begin(), go()) }))
    else begin()
    return () => {
      this.busy.delete(mine)
      this.free()
    }
  }
  /** Is this a slow line? Then the door opens once the first room is whole, and the others follow. */
  get slow() {
    return !!this.places && this.places[0] !== Infinity
  }
  /** On a slow line a farther room's file waits until nothing of the first room is on its way: it would only take the line from it. */
  private waits(rank: number) {
    return rank > 0 && this.slow && !this.opened && [...this.busy].some((b) => this.rank(b.url) === 0)
  }
  /** Gives away the places that are free. Who is next is asked anew each time, for the visitor walks. */
  private fill() {
    while (this.queue.length && this.running < this.places![+this.opened]) {
      let best = 0
      const ranks = this.queue.map((q) => this.rank(q.url))
      ranks.forEach((r, k) => r < ranks[best] && (best = k))
      if (this.waits(ranks[best])) return
      this.queue.splice(best, 1)[0].go()
    }
  }
  private free() {
    this.running--
    this.fill()
    if (this.running || !this.behind.length) return
    this.running++
    this.behind.shift()!()
  }
  /** Waits, on a slow line, until nothing else is on its way: for the beginnings of films nobody looks at yet, one after another. The answer gives the line back. */
  async after(): Promise<() => void> {
    this.places ??= atOnce()
    if (this.running && this.places[1] !== Infinity) await new Promise<void>((go) => this.behind.push(go))
    else this.running++
    let mine = true
    return () => {
      if (!mine) return
      mine = false
      // a file that came meanwhile may wait for this place
      this.free()
    }
  }
  /** Notes a download that has begun. */
  fly(url: string, leave: () => void): Flight & { land: () => void } {
    const flight: Flight & { land: () => void } = { url, begun: false, leave, land: () => void this.flights.delete(flight) }
    this.flights.add(flight)
    return flight
  }
  /** The visitor goes in without waiting: few at a time from now on, so that the room they walk to really comes next. */
  hurry() {
    this.places = [AT_ONCE, AT_ONCE]
    this.makeRoom()
  }
  /** Lets go what was asked for in farther rooms and of which nothing is here yet, as much as there are too many under way or as others are needed now. They queue again. */
  makeRoom() {
    const limit = this.places?.[+this.opened] ?? Infinity
    if (limit === Infinity) return
    const needed = this.queue.filter((q) => this.rank(q.url) === 0).length
    const many = Math.max(0, this.running - limit) + Math.min(needed, limit)
    const far = [...this.flights].filter((f) => !f.begun && this.rank(f.url) > 0).sort((a, b) => this.rank(b.url) - this.rank(a.url))
    for (const f of far.slice(0, many)) f.leave()
  }
  /** What the opening waits for is there. */
  open() {
    this.opened = true
    if (this.places) this.fill()
  }
  /** The file could not be had there: `status` is what was answered, 0 for a download that failed. The next are still asked for there, unless the store is away. */
  lost(status: number, at: string) {
    if (status && status < 500) return
    if (++this.broken >= BROKEN) this.rest()
    else if (!status) void this.alive(at).then((is) => is || this.rest())
  }
  /** Nothing is asked there just now. */
  get away() {
    return this.now() < this.until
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
  /** Grows with everything that comes from there. */
  get moved() {
    return this.heard
  }
  /** Something came from there. */
  came() {
    this.heard++
  }
  /** Is it there? One byte of a file is asked for, past every cache and the service worker; whatever else comes meanwhile says so too. One question at a time. */
  alive(at: string): Promise<boolean> {
    return (this.asking ??= new Promise<boolean>((say) => {
      const heard = this.heard
      const stop = new AbortController()
      let waited = 0
      let said = false
      const end = (is: boolean) => {
        if (said) return
        said = true
        clearInterval(bell)
        this.asking = null
        stop.abort()
        say(is)
      }
      const bell = setInterval(() => {
        waited += BEAT
        if (this.heard !== heard) end(true)
        else if (waited > PROBE) end(false)
      }, BEAT)
      this.get(at, { headers: { range: 'bytes=0-0' }, cache: 'no-store', credentials: 'omit', signal: stop.signal }).then((r) => end(r.status < 500), () => end(this.heard !== heard))
    }))
  }
  /**
   * Listens for one download. `mute` is called when the store is away: nothing at all came from there for as long as one has patience, and it
   * does not say that it is there either; or when this download is stuck. Counted in the page's own beats: while the page stood still
   * nothing could be heard, and that is not the store's fault. `waits`: whether there is anything to wait for just now.
   */
  listen(at: string, mute: () => void, waits: () => boolean = () => true) {
    let quiet = 0
    let stuck = 0
    let alone = 0
    let heard = this.heard
    let over = false
    const stop = () => {
      over = true
      clearInterval(bell)
    }
    const bell = setInterval(() => {
      const w = waits()
      alone = w ? alone + BEAT : 0
      stuck = w && this.heard === heard ? stuck + BEAT : 0
      quiet = w && this.heard === heard ? quiet + BEAT : 0
      heard = this.heard
      if (stuck > STUCK || alone > ALONE) {
        stop()
        mute()
      } else if (quiet > PATIENCE) {
        quiet = 0
        void this.alive(at).then((is) => {
          if (!is) this.rest()
          if (is || over) return
          stop()
          mute()
        })
      }
    }, BEAT)
    return {
      stop,
      /** Something came of this download. */
      came: () => {
        stuck = alone = 0
        this.came()
      },
    }
  }
}

export const store = new Store(process.env.NEXT_PUBLIC_FILES ?? '')
/** The store's host, for the page to join it before the museum asks for anything. */
export const storeHost = /^https?:\/\/[^/]+/.exec(process.env.NEXT_PUBLIC_FILES ?? '')?.[0]

/** The whole file from the store, or null: then the site is asked. */
export async function fromStore(url: string, from: Store = store, get: typeof fetch = fetch): Promise<Blob | null> {
  if (!from.of(url)) return null
  for (;;) {
    const file = await oneFlight(url, from, get)
    if (file !== 'let go') return file
  }
}
async function oneFlight(url: string, from: Store, get: typeof fetch): Promise<Blob | null | 'let go'> {
  const giveBack = await from.place(url)
  // it may have gone away while one waited
  const first = from.of(url)
  if (!first) {
    giveBack()
    return null
  }
  const stop = new AbortController()
  let ear: ReturnType<Store['listen']> | undefined
  let left = false
  let flight: ReturnType<Store['fly']> | undefined
  // a download that does not listen to its signal is left behind all the same
  const over = new Promise<never>((_, no) => {
    ear = from.listen(first, () => {
      no(new Error('silent'))
      stop.abort()
    })
    flight = from.fly(url, () => {
      left = true
      no(new Error('let go'))
      stop.abort()
    })
  })
  over.catch(() => {})
  try {
    const r = await Promise.race([get(first, { signal: stop.signal, credentials: 'omit', ...(from.rank(url) ? { priority: 'low' as const } : {}) }), over])
    ear?.came()
    if (!r.ok || !r.body) {
      void r.body?.cancel().catch(() => {})
      from.lost(r.status, first)
      return null
    }
    const parts: BlobPart[] = []
    const reader = r.body.getReader()
    let size = 0
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), over])
      if (done) break
      ear?.came()
      if (flight) flight.begun = true
      parts.push(value as Uint8Array<ArrayBuffer>)
      size += value.length
    }
    if (size < Number(r.headers.get('content-length') ?? 0)) throw new Error('broke off')
    from.whole()
    return new Blob(parts, { type: r.headers.get('content-type') ?? '' })
  } catch {
    if (left) return 'let go'
    if (!stop.signal.aborted) from.lost(0, first)
    return null
  } finally {
    ear?.stop()
    flight?.land()
    giveBack()
  }
}

/** Gives a film its address: the store's, and from where it broke off or went silent the site's. The answer says whether there was another one left. */
export function filmFrom(film: HTMLVideoElement, url: string, from: Store = store): () => boolean {
  const first = from.of(url)
  film.src = first ?? url
  if (!first) return () => false
  let onStore = true
  const toSite = () => {
    if (!onStore) return false
    onStore = false
    ear.stop()
    const at = film.currentTime
    const played = !film.paused
    film.src = url
    if (at) film.addEventListener('loadedmetadata', () => (film.currentTime = at), { once: true })
    if (played) film.play().catch(() => {})
    return true
  }
  // for its first picture, or for the next while it plays
  const ear = from.listen(first, toSite, () => (film.readyState === 0 ? film.networkState === 2 : !film.paused && film.readyState < 3))
  // a film that fills the line is a sign of life for the pictures that wait behind it
  film.addEventListener('progress', () => {
    if (onStore) ear.came()
  })
  return toSite
}
