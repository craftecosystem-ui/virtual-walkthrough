/** The large files are asked for in the museum's store first, and come from the site where that does not answer (utils/store.ts, utils/again.ts, public/sw.js, scripts/deploy/files.mjs). */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import vm from 'node:vm'
import { ARTWORKS } from '../../src/museum/config/artworks'
import { VIDEOS } from '../../src/museum/config/videos'
import { filmFile } from '../../src/museum/media/filmWords'
import { askAgain } from '../../src/museum/utils/again'
import { ALONE, AT_ONCE, filmFrom, forOpening, fromStore, LARGE, lineSpeed, Store, STUCK } from '../../src/museum/utils/store'

const AT = 'https://store.example.org/hand-block/assets/0123456789ab'
const HERE = 'https://museum.example.org'
const PICTURE = '/artworks/hero-01.2048.webp'
const refuses = () => Promise.reject(new TypeError('Failed to fetch'))
const status = (n: number) => async () => new Response('no', { status: n })

test('pictures, models and films are asked for in the store, small things and uploads are not', () => {
  const s = new Store(AT)
  assert.equal(s.of(PICTURE), AT + PICTURE)
  assert.equal(s.of('/models/opt/cc0/brass_pot_01.glb'), `${AT}/models/opt/cc0/brass_pot_01.glb`)
  assert.equal(s.of(filmFile('/videos/welcome-film.jpg')), `${AT}/videos/welcome-film.jpg`)
  for (const u of ['/brand/og-image.jpg', '/decor/mandala.svg', '/audio/ambience.mp3', '/api/content', '/models/cc0/brass_pot_01/brass_pot_01_1k.gltf', 'https://cdn.example/artworks/a-01234567.jpg', '/media/artworks/a-01234567.jpg', '/artworks/../x.jpg', 'blob:x', 'data:x']) assert.equal(s.of(u), null, u)
  assert.equal(new Store('').of(PICTURE), null)
})
test('what the museum hangs by itself is there under these names', () => {
  for (const u of [...ARTWORKS.map((a) => a.image), ...VIDEOS.flatMap((v) => [v.src, v.poster])].filter((u): u is string => !!u && u.startsWith('/'))) {
    assert.ok(LARGE.test(u), u)
    assert.ok(fs.existsSync(`public${u}`), u)
  }
})
const settle = () => new Promise((ok) => setImmediate(ok))
const there = async () => new Response('p', { status: 206 })
test('a store that is away is left alone for five minutes, one that lacks a file or lost one is not', async () => {
  let now = 0
  const s = new Store(AT, () => now, refuses)
  assert.equal(await fromStore(PICTURE, s, status(403)), null)
  await settle()
  assert.ok(s.of(PICTURE))
  assert.equal(await fromStore(PICTURE, s, refuses), null)
  await settle()
  assert.equal(s.of(PICTURE), null)
  now = 300_000
  assert.ok(s.of(PICTURE))
  const well = new Store(AT, () => 0, there)
  for (const get of [refuses, status(503)]) await fromStore(PICTURE, well, get)
  await settle()
  assert.ok(well.of(PICTURE), 'it says that it is there')
})
test('a file comes whole and with its kind; one that breaks off does not count', async () => {
  const s = new Store(AT, undefined, there)
  const file = await fromStore(PICTURE, s, async () => new Response('picture', { headers: { 'content-type': 'image/webp', 'content-length': '7' } }))
  assert.equal(await file!.text(), 'picture')
  assert.equal(file!.type, 'image/webp')
  assert.equal(await fromStore(PICTURE, s, async () => new Response('pict', { headers: { 'content-length': '7' } })), null)
})
test('one download that breaks off while others arrive does not send the visit to the site; three in a row do', async () => {
  const s = new Store(AT, undefined, there)
  const cut = async () => new Response('pict', { headers: { 'content-length': '7' } })
  const fine = async () => new Response('picture', { headers: { 'content-length': '7' } })
  for (const get of [cut, cut, fine, cut, cut]) await fromStore(PICTURE, s, get)
  assert.ok(s.of(PICTURE))
  await fromStore(PICTURE, s, cut)
  assert.equal(s.of(PICTURE), null)
})
/** Time passes in steps, and what is promised is kept in between. */
async function pass(t: { mock: { timers: { tick(ms: number): void } } }, ms: number) {
  for (let k = 0; k < ms; k += 250) {
    t.mock.timers.tick(250)
    if (k % 1000 === 0) await settle()
  }
  await settle()
}
test('forty-five files on a slow line: a few at a time, every one asked for once, none given up while the store says it is there', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  let probes = 0
  const s = new Store(AT, undefined, () => (probes++, there()), [AT_ONCE, AT_ONCE])
  let open = 0
  let most = 0
  const asked: string[] = []
  const slow = (async (u: string) => {
    asked.push(u)
    most = Math.max(most, ++open)
    // no byte for 20 seconds, although the store is well
    await new Promise<void>((ok) => { const i = setInterval(() => { clearInterval(i); ok() }, 20_000) })
    open--
    return new Response('picture')
  }) as unknown as typeof fetch
  const names = Array.from({ length: 45 }, (_, k) => `/artworks/work-${k}.2048.webp`)
  const all = Promise.all(names.map((n) => fromStore(n, s, slow)))
  await pass(t, 6 * 25_000)
  const files = await all
  assert.ok(files.every(Boolean), 'all came from the store')
  assert.equal(new Set(asked).size, 45)
  assert.equal(asked.length, 45)
  assert.equal(most, AT_ONCE)
  assert.ok(probes > 0)
})
test('until the museum is there more are under way, enough for a page that stands still; afterwards eight', async () => {
  assert.deepEqual([0.5, 1, 2, 3, 7].map(forOpening), [8, 10, 20, 24, 24])
  const s = new Store(AT, undefined, there, [24, 8])
  const back: (() => void)[] = []
  for (let k = 0; k < 40; k++) void s.place().then((b) => back.push(b))
  await settle()
  assert.equal(back.length, 24)
  s.open()
  for (let k = 0; k < 16; k++) back[k]()
  await settle()
  assert.equal(back.length, 24, 'eight are left, nobody new')
  for (let k = 16; k < 40; k++) {
    back[k]()
    await settle()
    assert.equal(back.length, Math.min(40, k + 9), 'one goes, one comes')
  }
})
test('a slow line is known by how the page’s own files came, together', () => {
  const f = (transferSize: number, responseStart: number, responseEnd: number) => ({ transferSize, responseStart, responseEnd })
  assert.equal(lineSpeed([f(1_000_000, 100, 1100), f(1_000_000, 100, 1100)]), 16, 'two at a time share the line')
  assert.equal(lineSpeed([f(500_000, 0.1, 1000.1), f(0, 1, 9000), f(500_000, 5000, 6000)]), 4, 'copies and pauses do not count')
  assert.equal(lineSpeed([f(1000, 1, 100)]), null)
})
test('a store that says nothing at all is given up, and so is one download that is stuck; a film’s bytes are a sign of life', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const never = () => new Promise<never>(() => {})
  const s = new Store(AT, undefined, never, [AT_ONCE, AT_ONCE])
  const files = Promise.all(Array.from({ length: 12 }, () => fromStore(PICTURE, s, never)))
  const film = Object.assign(new EventTarget(), { src: '', readyState: 0, networkState: 2, paused: true, currentTime: 0 }) as unknown as HTMLVideoElement
  filmFrom(film, '/videos/welcome-film.webm', s)
  for (let k = 0; k < 10; k++) {
    film.dispatchEvent(new Event('progress'))
    await pass(t, 4000)
  }
  assert.ok(s.of(PICTURE), '40 seconds behind a film')
  await pass(t, 14_000)
  assert.ok((await files).every((f) => f === null), 'those that waited for a place too')
  assert.equal(s.of(PICTURE), null)
  assert.equal(film.src, '/videos/welcome-film.webm')
  const well = new Store(AT, undefined, there)
  const stuck = fromStore(PICTURE, well, never)
  await pass(t, STUCK + 1000)
  assert.equal(await stuck, null)
  assert.ok(well.of(PICTURE), 'the next is asked for there all the same')
})
test('a film behind busy room files stays with the store; when the store falls silent it goes to the site', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const s = new Store(AT, undefined, there)
  const waiting = () => Object.assign(new EventTarget(), { src: '', readyState: 0, networkState: 2, paused: true, currentTime: 0 }) as unknown as HTMLVideoElement
  const film = waiting()
  filmFrom(film, '/videos/welcome-film.webm', s)
  for (let k = 0; k < 100_000; k += 2000) {
    s.came()
    await pass(t, 2000)
  }
  assert.equal(film.src, `${AT}/videos/welcome-film.webm`)
  await pass(t, STUCK + 2000)
  assert.equal(film.src, '/videos/welcome-film.webm', 'the store says that it is there, and sends nothing')
  const dead = new Store(AT, undefined, refuses)
  const other = waiting()
  filmFrom(other, '/videos/welcome-film.webm', dead)
  await pass(t, 5000)
  assert.equal(other.src, '/videos/welcome-film.webm')
})
test('a film not yet begun goes to the site when the store went away meanwhile', () => {
  const s = new Store(AT, () => 0, there)
  const film = Object.assign(new EventTarget(), { src: '', readyState: 0, networkState: 1, paused: true, currentTime: 0 }) as unknown as HTMLVideoElement
  const toSite = filmFrom(film, '/videos/welcome-film.webm', s)
  assert.equal(s.away, false)
  s.rest()
  assert.equal(s.away, true)
  assert.equal(toSite(), true)
  assert.equal(film.src, '/videos/welcome-film.webm')
  assert.equal(toSite(), false)
})
test('after "Enter without waiting" eight at a time; what has not begun in farther rooms is let go for what is needed now, and comes later, once', async () => {
  const asked: string[] = []
  const flying = new Map<string, { chunk: () => void; end: () => void }>()
  const get = ((at: string, how: RequestInit) => {
    const name = at.split('/').at(-1)!
    asked.push(name)
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        flying.set(name, { chunk: () => c.enqueue(new Uint8Array(3)), end: () => c.close() })
        how.signal!.addEventListener('abort', () => {
          flying.delete(name)
          c.error(new Error('aborted'))
        })
      },
    })
    return Promise.resolve(new Response(body))
  }) as typeof fetch
  const s = new Store(AT, () => 0, there, [24, 8])
  const near = new Set<string>()
  s.rank = (u) => (near.has(u) ? 0 : 1 + Number(/\d+/.exec(u)![0]))
  const url = (k: number) => `/artworks/w${k}.1024.webp`
  const got = Array.from({ length: 40 }, (_, k) => fromStore(url(k), s, get))
  await settle()
  assert.equal(flying.size, 24)
  for (const k of [22, 23]) flying.get(`w${k}.1024.webp`)!.chunk()
  await settle()
  s.hurry()
  for (let k = 0; k < 5; k++) await settle()
  assert.equal(flying.size, 8)
  assert.ok(flying.has('w22.1024.webp') && flying.has('w23.1024.webp'), 'what has begun is brought to its end')
  // the visitor walks into the room of 38 and 39, which nobody has asked for yet
  for (const k of [38, 39]) near.add(url(k))
  s.makeRoom()
  for (let k = 0; k < 5; k++) await settle()
  assert.equal(flying.size, 8)
  assert.ok(flying.has('w38.1024.webp') && flying.has('w39.1024.webp'))
  while (flying.size) {
    for (const [name, f] of [...flying]) {
      flying.delete(name)
      f.chunk()
      f.end()
    }
    for (let k = 0; k < 5; k++) await settle()
    assert.ok(flying.size <= 8, String(flying.size))
  }
  assert.equal((await Promise.all(got)).filter((b) => b?.size).length, 40, 'every one came, from the store')
  assert.equal(new Set(asked).size, 40)
  assert.equal(s.away, false, 'what is let go says nothing about the store')
})
test('on a quick line nothing is let go', async () => {
  const s = new Store(AT, () => 0, there, [Infinity, Infinity])
  s.rank = () => 5
  let left = 0
  for (let k = 0; k < 40; k++) s.fly(`/artworks/w${k}.jpg`, () => left++)
  s.makeRoom()
  assert.equal(left, 0)
})
test('one download nothing comes of, while others arrive, is not waited for without end', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const s = new Store(AT, undefined, there)
  let got: unknown = 'waits'
  void fromStore(PICTURE, s, () => new Promise<never>(() => {})).then((f) => (got = f))
  for (let k = 0; k < ALONE; k += 2000) {
    assert.equal(got, 'waits')
    s.came()
    await pass(t, 2000)
  }
  await pass(t, 1000)
  assert.equal(got, null)
})
test('on a slow line the films nobody looks at begin behind everything else, one after another; on a quick one at once', async () => {
  const s = new Store(AT, undefined, there, [2, 1])
  const got: string[] = []
  const back: Record<string, () => void> = {}
  const ask = (name: string, how: Promise<() => void>) => void how.then((b) => { got.push(name); back[name] = b })
  ask('a', s.place())
  ask('b', s.place())
  ask('film 1', s.after())
  ask('film 2', s.after())
  ask('c', s.place())
  await settle()
  assert.deepEqual(got, ['a', 'b'])
  for (const [name, next] of [['a', 'c'], ['b', ''], ['c', 'film 1'], ['film 1', 'film 2'], ['film 2', '']]) {
    const n = got.length
    back[name]()
    if (name === 'film 1') back[name]()
    await settle()
    assert.deepEqual(got.slice(n), next ? [next] : [], `after ${name}`)
  }
  const quick = new Store(AT, undefined, there, [Infinity, Infinity])
  for (const n of ['x', 'y', 'z']) ask(n, n === 'x' ? quick.place() : quick.after())
  await settle()
  assert.deepEqual(got.slice(-3), ['x', 'y', 'z'])
})
test('a loader takes the file from the store, else from the site, and the opening screen counts it until it is there', async () => {
  const was = globalThis.fetch
  const list: string[] = []
  const manager = { itemStart: (u: string) => list.push(`+${u}`), itemEnd: (u: string) => list.push(`-${u}`) }
  const asked: string[] = []
  class Kind {
    manager = manager
    load(url: string, ok: (d: unknown) => void) {
      asked.push(url.replace(/^blob:.*/, 'blob'))
      manager.itemStart('inner')
      setTimeout(() => { ok('file'); manager.itemEnd('inner') }, 5)
    }
  }
  askAgain(Kind, [1], new Store(AT, undefined, there))
  try {
    for (const [answer, from] of [[async () => new Response('x'), 'blob'], [refuses, PICTURE]] as const) {
      asked.length = list.length = 0
      globalThis.fetch = answer as typeof fetch
      await new Promise((ok) => new Kind().load(PICTURE, ok))
      await new Promise((ok) => setTimeout(ok, 5))
      assert.deepEqual(asked, [from])
      assert.deepEqual(list, [`+${PICTURE}`, '+inner', `-${PICTURE}`, '-inner'], 'the list is never empty in between')
    }
  } finally {
    globalThis.fetch = was
  }
})

/** The worker with stores that keep what is put into them. */
function worker(userAgent = 'Chrome/143.0.0.0') {
  const heard: Record<string, (e: unknown) => void> = {}
  const kept = new Map<string, Response>()
  const asked: string[] = []
  const name = (k: string | { url: string }) => (typeof k === 'string' ? k : k.url)
  const bare = (u: string) => u.split('?')[0]
  const c = {
    match: async (k: string | { url: string }, o?: { ignoreSearch?: boolean }) => (o?.ignoreSearch ? [...kept].find(([u]) => bare(u) === bare(name(k)))?.[1] : kept.get(name(k))),
    put: async (k: string | { url: string }, r: Response) => void kept.set(name(k), r),
    keys: async (k?: string) => [...kept.keys()].filter((u) => !k || bare(u) === bare(k)).map((url) => ({ url })),
    delete: async (k: { url: string }) => kept.delete(k.url),
  }
  const answer = (u: string) => Object.defineProperties(new Response(u, { headers: { 'cache-control': 'public', date: new Date().toUTCString() } }), { url: { value: u }, clone: { value: () => answer(u) } }) as Response
  const self = { navigator: { userAgent }, addEventListener: (k: string, f: (e: unknown) => void) => { heard[k] = f }, location: { origin: HERE }, clients: { claim: async () => {} } }
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, URL, caches: { open: async () => c, keys: async () => [] }, fetch: async (r: { url: string }) => { asked.push(r.url); return answer(r.url) }, console })
  const ask = async (url: string, range = false) => {
    let p: Promise<Response> | undefined
    heard.fetch({ request: { method: 'GET', url, mode: 'cors', destination: '', headers: new Headers(range ? { range: 'bytes=0-' } : {}) }, respondWith: (x: Promise<Response>) => { p = x }, waitUntil() {} })
    const r = await p
    await new Promise((ok) => setTimeout(ok, 5))
    return r?.url
  }
  return { ask, asked, kept }
}
test('the worker keeps one copy of a file, whichever address is asked, and lets go of the one of an earlier build', async () => {
  const w = worker()
  assert.equal(await w.ask(HERE + PICTURE), HERE + PICTURE)
  assert.equal(await w.ask(AT + PICTURE), AT + PICTURE, 'nobody knows of which build the site’s copy was')
  assert.equal(await w.ask(AT + PICTURE), AT + PICTURE)
  assert.equal(await w.ask(HERE + PICTURE), AT + PICTURE, 'a page that asks the site gets the same copy')
  assert.equal(w.asked.length, 2)
  assert.equal(w.kept.size, 1)
  const next = AT.replace('0123456789ab', 'ba9876543210')
  assert.equal(await w.ask(next + PICTURE), next + PICTURE)
  assert.deepEqual([...w.kept.keys()], [`${HERE + PICTURE}?of=ba9876543210`])
})
test('the worker leaves parts of films, and in Safari all large files, to the browser', async () => {
  const w = worker()
  assert.equal(await w.ask(`${AT}/videos/welcome-film.webm`, true), undefined)
  assert.equal(await w.ask('https://elsewhere.example/a.glb'), undefined)
  const safari = worker('Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/604.1')
  assert.equal(await safari.ask(AT + PICTURE), undefined)
})

/* ------------------------------ scripts/deploy/files.mjs against a store that answers as told ------------------------------ */
const ROOT = process.cwd()
const FILES: Record<string, [string, string]> = { '/artworks/a.jpg': ['image/jpeg', 'picture'], '/models/team/b.glb': ['model/gltf-binary', 'shape'], '/videos/c.webm': ['video/webm', 'f'.repeat(300)] }
interface Lying { head: Record<string, string>; body: string }
let dir = ''
let lies = new Map<string, Lying>()
let list: Record<string, { sha: string; size: number }> | null = null
const good = () => new Map(Object.entries(FILES).map(([f, [type, body]]) => [f, { body, head: { 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=31536000, immutable' } as Record<string, string> }]))
const listOf = () => Object.fromEntries(Object.entries(FILES).map(([f, [, body]]) => [f, { sha: createHash('sha256').update(body).digest('hex'), size: body.length }]))
const cdn = http.createServer((q, r) => {
  const f = /^\/hand-block\/assets\/[0-9a-f]{12}(\/.*)$/.exec(q.url!)?.[1]
  if (f === '/complete.json' && list) return r.end(JSON.stringify(list))
  const x = f && lies.get(f)
  if (!x) return r.writeHead(403).end()
  const m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range ?? '')
  const b = m ? x.body.slice(+m[1], +m[2] + 1) : x.body
  r.writeHead(m ? 206 : 200, { ...x.head, 'content-length': b.length }).end(q.method === 'HEAD' ? undefined : b)
})
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'files-'))
  for (const [f, [, body]] of Object.entries({ ...FILES, '/brand/small.jpg': ['', 'small'] as [string, string] })) {
    fs.mkdirSync(path.join(dir, 'public', path.dirname(f)), { recursive: true })
    fs.writeFileSync(path.join(dir, 'public', f), body)
  }
  await new Promise<void>((ok) => cdn.listen(0, '127.0.0.1', ok))
})
after(() => {
  cdn.close()
  fs.rmSync(dir, { recursive: true, force: true })
})
const run = (what: string, more: Record<string, string> = {}) =>
  new Promise<{ code: number; said: string; note: { at: string } | null }>((ok) => {
    const env = { ...process.env, VERCEL_ENV: 'production', FILES: '', S3_PUBLIC_BASE_URL: `http://127.0.0.1:${(cdn.address() as AddressInfo).port}/`, ...more }
    execFile(process.execPath, [path.join(ROOT, 'scripts/deploy/files.mjs'), what], { cwd: dir, env }, (e, out, err) => {
      const note = path.join(dir, 'files.json')
      ok({ code: e ? Number(e.code) : 0, said: out + err, note: fs.existsSync(note) ? JSON.parse(fs.readFileSync(note, 'utf8')) : null })
    })
  })

test('a build whose files are all in the store notes the address, and keeps them in the deployment', async () => {
  lies = good()
  list = listOf()
  const r = await run('build')
  assert.equal(r.code, 0, r.said)
  assert.match(r.note!.at, /\/hand-block\/assets\/[0-9a-f]{12}$/)
  assert.ok(fs.existsSync(path.join(dir, 'public/artworks/a.jpg')))
  const c = await run('check')
  assert.equal(c.code, 0, c.said)
})
test('for production it stops when one is missing, short, of another kind, packed on the way, or not to be read from here', async () => {
  const wrong: [(m: Map<string, Lying>) => void, RegExp][] = [
    [(m) => m.delete('/artworks/a.jpg'), /a\.jpg: the store answers 403/],
    [(m) => { m.get('/artworks/a.jpg')!.body = 'pic' }, /a\.jpg: 3 bytes lie there, not 7/],
    [(m) => { m.get('/artworks/a.jpg')!.head['content-type'] = 'text/html' }, /its type is "text\/html"/],
    [(m) => { m.get('/models/team/b.glb')!.head['content-encoding'] = 'br' }, /packed on the way/],
    [(m) => { delete m.get('/videos/c.webm')!.head['access-control-allow-origin'] }, /no other address may read it/],
  ]
  for (const [spoil, says] of wrong) {
    lies = good()
    list = listOf()
    spoil(lies)
    const r = await run('build')
    assert.equal(r.code, 1, r.said)
    assert.match(r.said, says)
    assert.match(r.said, /STOPPED/)
    assert.equal(r.note, null)
  }
  lies = good()
  list = null
  assert.match((await run('build')).said, /answers 403 for its complete\.json/)
  assert.equal((await run('build', { S3_PUBLIC_BASE_URL: '' })).code, 1)
})
test('a preview, a check without settings, and whoever asks for it build from the site alone', async () => {
  lies = good()
  list = null
  for (const more of [{ VERCEL_ENV: 'preview' }, { VERCEL_ENV: '', S3_PUBLIC_BASE_URL: '' }, { FILES: 'inside' }] as Record<string, string>[]) {
    const r = await run('build', more)
    assert.equal(r.code, 0, r.said)
    assert.equal(r.note, null)
  }
})
test('the comparison after sending reads every file and finds one that is another', async () => {
  lies = good()
  list = listOf()
  lies.get('/artworks/a.jpg')!.body = 'pictur!'
  const r = await run('check')
  assert.equal(r.code, 1)
  assert.match(r.said, /a\.jpg: another file lies there/)
})
