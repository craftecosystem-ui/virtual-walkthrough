/**
 * What three.js' own loaders fetch (models, textures, pictures) is asked for again when it is lost on the way, up to four times in all; they ask
 * only once, and what was lost stayed away until the page was loaded anew. Safari closes a service worker that has lived long, and what it was
 * fetching is lost with it: so from the second question on the address carries `again`, which the worker leaves to the browser (public/sw.js).
 * What lies in the museum's store is asked for there first, once (store.ts). Imported once, before everything else of the scene.
 */
import { FileLoader, ImageLoader, type LoadingManager } from 'three'
import { fromStore, store } from './store'
import { underway } from './underway'

const PAUSES = [400, 1200, 3000]
type Load = (url: string, onLoad?: (data: never) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) => unknown

/** The same file, past the service worker; another site's address stays as it is. */
export function past(url: string, k: number, here = globalThis.location?.origin): string {
  if (!url.startsWith('/') && !(here && url.startsWith(`${here}/`))) return url
  return `${url}${url.includes('?') ? '&' : '?'}again=${k}`
}
/** The server has it not: asking again is of no use. */
const notThere = (e: unknown) => {
  const s = (e as { response?: { status?: number } } | null)?.response?.status ?? 0
  return s >= 400 && s < 500 && s !== 408 && s !== 429
}
/** A model says at its head how long it is. Sent packed, nothing else tells that its end is missing. */
const cutOff = (d: unknown) => {
  if (!(d instanceof ArrayBuffer) || d.byteLength < 12) return false
  const v = new DataView(d)
  return v.getUint32(0, true) === 0x46546c67 && v.getUint32(8, true) > d.byteLength
}

interface Loader {
  manager?: LoadingManager
  path?: string
}

export function askAgain(kind: { prototype: object }, pauses: readonly number[] = PAUSES, from = store) {
  const loader = kind.prototype as { load: Load }
  const once = loader.load
  loader.load = function (this: Loader, url, loaded, onProgress, failed) {
    // what is in memory already (blob:, data:) cannot be lost on the way
    if (!/^(\/|https?:)/.test(url)) return once.call(this, url, loaded, onProgress, failed)
    const over = underway.begin(url)
    const onLoad = (d: never) => (over(), loaded?.(d))
    const onError = (e: unknown) => (over(), failed?.(e))
    let k = 0
    const lost = (e: unknown) => {
      if (k >= pauses.length || notThere(e)) return onError(e)
      const wait = pauses[k++] * (1 + 0.3 * Math.random())
      setTimeout(() => ask(past(url, k)), wait)
    }
    const ask = (u: string) => once.call(this, u, (d) => (cutOff(d) ? lost(new Error(`${url} ends too soon`)) : onLoad(d)), onProgress, lost)
    if (this.path || !from.of(url)) return ask(url)
    // on the manager's list from the first question to the last: the opening screen waits for that list to be empty
    this.manager?.itemStart(url)
    void fromStore(url, from).then((file) => {
      if (!file) ask(url)
      else {
        const at = URL.createObjectURL(file)
        const done = () => URL.revokeObjectURL(at)
        once.call(this, at, (d) => (done(), onLoad(d)), onProgress, () => (done(), ask(url)))
      }
      this.manager?.itemEnd(url)
    })
  }
}
/** The same for what no loader fetches; it comes whole. */
export async function fetched(url: string, how?: RequestInit, pauses: readonly number[] = PAUSES): Promise<Blob> {
  const file = await fromStore(url)
  if (file) return file
  for (let k = 0; ; k++) {
    try {
      const response = await fetch(k ? past(url, k) : url, how)
      if (!response.ok) throw Object.assign(new Error(`${response.status} ${url}`), { response })
      return await response.blob()
    } catch (e) {
      if (k >= pauses.length || notThere(e)) throw e
    }
    await new Promise((r) => setTimeout(r, pauses[k] * (1 + 0.3 * Math.random())))
  }
}
askAgain(FileLoader)
askAgain(ImageLoader)
/** The same for a picture that is painted onto a canvas. */
export const pictured = (url: string): Promise<HTMLImageElement> => new ImageLoader().loadAsync(url)
