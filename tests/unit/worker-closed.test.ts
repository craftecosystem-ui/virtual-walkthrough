/** What the service worker (public/sw.js) leaves to the browser, and that a file lost on the way is asked for again past it (src/museum/utils/again.ts). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { askAgain, fetched, past } from '../../src/museum/utils/again'

const HERE = 'https://museum.example.org'
const SAFARI = ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1']
const OTHERS = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0']
const LARGE = ['/models/a/b.glb', '/artworks/c.2048.webp', '/videos/d.mp4']
function worker(userAgent: string, kept: string[] = []) {
  const heard: Record<string, (e: unknown) => void> = {}
  const store = new Set(kept.map((p) => HERE + p))
  const c = { match: async () => undefined, put: async () => {}, keys: async () => [...store].map((url) => ({ url })), delete: async (k: { url: string }) => store.delete(k.url) }
  const self = { navigator: { userAgent }, addEventListener: (k: string, f: (e: unknown) => void) => { heard[k] = f }, location: { origin: HERE }, clients: { claim: async () => {} } }
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, URL, caches: { open: async () => c, keys: async () => [] }, fetch: async () => new Response(''), console })
  const takes = (path: string, mode = 'cors') => {
    let t = false
    heard.fetch({ request: { method: 'GET', url: HERE + path, mode, destination: '', headers: new Headers() }, respondWith: (p: Promise<unknown>) => { t = true; void p.catch?.(() => {}) }, waitUntil() {} })
    return t
  }
  return { takes, store, wake: () => new Promise<void>((ok) => heard.activate({ waitUntil: (p: Promise<void>) => void p.then(ok) })) }
}
test('in Safari, and in every browser on an iPad, the large files do not go through the worker', () => {
  for (const who of SAFARI) {
    const w = worker(who)
    for (const p of LARGE) assert.equal(w.takes(p), false, p)
    for (const p of ['/_next/static/a.js', '/api/content', '/audio/a.mp3']) assert.equal(w.takes(p), true, p)
    assert.equal(w.takes('/gallery', 'navigate'), true)
  }
  for (const who of OTHERS) for (const p of LARGE) assert.equal(worker(who).takes(p), true, p)
})
test('there it lets go of what an earlier worker kept of them, and of nothing else', async () => {
  const other = '/_next/static/a.js', a = worker(SAFARI[0], [...LARGE, other]), b = worker(OTHERS[0], [...LARGE, other])
  await a.wake()
  await b.wake()
  assert.deepEqual([...a.store], [HERE + other])
  assert.equal(b.store.size, LARGE.length + 1)
})
test('what is asked for again goes past the worker in every browser', () => {
  for (const who of [...SAFARI, ...OTHERS]) for (const p of LARGE) assert.equal(worker(who).takes(past(p, 1)), false, p)
  assert.equal(past('https://elsewhere.example/a.glb', 1, HERE), 'https://elsewhere.example/a.glb')
  assert.equal(past('/a.glb?v=2', 1, HERE), '/a.glb?v=2&again=1')
})

/** A loader that answers as told, one answer after another, the last for ever. */
function loader(...says: unknown[]) {
  const asked: string[] = []
  class Kind {
    load(url: string, ok: (d: unknown) => void, _: unknown, no: (e: unknown) => void) {
      asked.push(url)
      const a = says[Math.min(asked.length, says.length) - 1]
      setTimeout(() => (a instanceof Error ? no(a) : ok(a)), 0)
    }
  }
  askAgain(Kind, [1, 1, 1])
  return { asked, get: (url: string) => new Promise((ok, no) => new Kind().load(url, ok, undefined, no)) }
}
const lost = new TypeError('Service Worker context closed')
test('a file that comes at once is asked for once; one that is lost is asked for again, four times at most', async () => {
  const a = loader('a')
  assert.equal(await a.get('/a'), 'a')
  assert.deepEqual(a.asked, ['/a'])
  const b = loader(lost, lost, lost, 'b')
  assert.equal(await b.get('/b'), 'b')
  assert.deepEqual(b.asked, ['/b', '/b?again=1', '/b?again=2', '/b?again=3'])
  const c = loader(lost)
  await assert.rejects(c.get('/c'), /context closed/)
  assert.equal(c.asked.length, 4)
})
test('what is not there, and what is in memory, is not asked for again', async () => {
  const gone = loader(Object.assign(new Error('404'), { response: { status: 404 } })), here = loader(lost)
  await assert.rejects(gone.get('/a'))
  await assert.rejects(here.get('blob:x'))
  assert.equal(gone.asked.length + here.asked.length, 2)
})
test('a picture that no loader fetches is asked for again too', async () => {
  const was = globalThis.fetch, asked: string[] = []
  globalThis.fetch = (async (u: string) => { asked.push(u); if (asked.length < 3) throw lost; return new Response('a') }) as unknown as typeof fetch
  try { assert.equal((await fetched('/a.jpg', undefined, [1, 1, 1])).size, 1) } finally { globalThis.fetch = was }
  assert.deepEqual(asked, ['/a.jpg', '/a.jpg?again=1', '/a.jpg?again=2'])
})
test('a model whose end is missing is asked for again', async () => {
  const glb = new ArrayBuffer(64), v = new DataView(glb)
  v.setUint32(0, 0x46546c67, true)
  v.setUint32(8, 64, true)
  const l = loader(glb.slice(0, 40), glb)
  assert.equal(((await l.get('/a.glb')) as ArrayBuffer).byteLength, 64)
  assert.equal(l.asked.length, 2)
})
