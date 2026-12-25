/**
 * The museum's side of Sutradhar (src/museum/sutradhar, src/server/sutradhar.ts): `?review`, `?preview` and values. Pins that
 * nothing of it is there unless it is configured: the same content, no query, no message, no frame; and that drafts are shown
 * only to a signed link of this museum and exhibition, and are never saved.
 *
 * Real route handler, throwaway SQLite with Sutradhar's two tables.
 */
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, it } from 'node:test'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'museum-sutradhar-'))
process.env.DB_PATH = path.join(dir, 'museum.sqlite')
process.env.MEDIA_DIR = path.join(dir, 'media')
const OURS = ['SUTRADHAR_VALUES', 'SUTRADHAR_PREVIEW_SECRET', 'NEXT_PUBLIC_SUTRADHAR_ORIGIN']
for (const k of ['DATABASE_URL', 'USE_REMOTE', 'S3_BUCKET', 'VERCEL', ...OURS]) delete process.env[k]

const { SITE } = await import('../../src/site')
const { services } = await import('../../src/server/services')
const { publicContent } = await import('../../src/server/handlers/content')
const { MUSEUM } = await import('../../src/museum/config/museum')
const { officeAround, switchesOf } = await import('../../src/museum/sutradhar/switches')
const { applyValues } = await import('../../src/museum/sutradhar/values')
const page = await import('../../src/museum/sutradhar/page')
const config = (await import('../../next.config')).default

type View = import('../../src/museum/sutradhar/page').View
type Rec = Record<string, unknown>
type Doc = Rec & { artworks: Rec[]; objects: Rec[]; artisans: Rec[]; exhibition: Rec; welcome: Rec; tour?: Rec[]; exhibitionMeta: Rec; preview?: string; values?: { scope: string; key: string; json: unknown }[] }
const SECRET = 'a-secret-only-for-this-test-0123456789'
const ORIGIN = 'https://sutradhar.example.org'
const db = (await services()).db
const text = async (q = '') => (await publicContent(new Request(`http://museum.test/api/content${q}`))).text()
const get = async (q = '') => JSON.parse(await text(q)) as Doc
const plain = await get()
const EX = plain.exhibitionMeta.id as string
const sign = (p: Rec, secret = SECRET) => {
  const payload = Buffer.from(JSON.stringify(p)).toString('base64url')
  return `v1.${payload}.${createHmac('sha256', secret).update(`sutradhar-preview.v1.${payload}`).digest('base64url')}`
}
const soon = () => Math.floor(Date.now() / 1000) + 600
const good = () => `?preview=${sign({ m: SITE.id, e: EX, exp: soon() })}`
const change = (type: string, item: string, at: string, value: unknown, o: Rec = {}) =>
  db.run('INSERT INTO sd_changes (museum, exhibition, type, item, path, after, op, state) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [
    (o.museum as string) ?? SITE.id, o.exhibition === undefined ? EX : (o.exhibition as string | null), type, item, at, JSON.stringify(value ?? null), (o.op as string) ?? 'set', (o.state as string) ?? 'draft'])

before(async () => {
  await db.run('CREATE TABLE sd_values (museum TEXT, scope TEXT, key TEXT, json TEXT)')
  await db.run('CREATE TABLE sd_changes (id INTEGER PRIMARY KEY, museum TEXT, exhibition TEXT, type TEXT, item TEXT, path TEXT, after TEXT, op TEXT, state TEXT)')
})
beforeEach(async () => {
  for (const k of OURS) delete process.env[k]
  await db.run('DELETE FROM sd_changes')
  await db.run('DELETE FROM sd_values')
})
after(async () => {
  await (db as unknown as { close?: () => unknown }).close?.()
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
})

it('is not there unless it is configured, whatever the address says and the tables hold', async () => {
  const was = await text()
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'museum', 'walking.speed', '2'])
  await change('introduction', 'introduction', 'title', 'A draft')
  const asked: string[] = []
  const query = db.query
  db.query = ((sql: string, p?: never) => (asked.push(sql), query.call(db, sql, p))) as typeof db.query
  try {
    for (const q of ['', '?review', good(), '?review&preview=1']) assert.equal(await text(q), was, q)
  } finally {
    db.query = query
  }
  assert.ok(asked.length > 0)
  assert.deepEqual(asked.filter((s) => /sd_/.test(s)), [])
  for (const o of [undefined, '', '*', 'sutradhar.example.org', ORIGIN + '/', ORIGIN + '/x', 'http://sutradhar.example.org', `${ORIGIN} https://other.org`]) assert.equal(switchesOf(o, '?review&preview=x', true), null, String(o))
  assert.equal(switchesOf(ORIGIN, '', true), null)
  assert.equal(switchesOf(ORIGIN, '?review', false), null)
  assert.deepEqual(switchesOf(ORIGIN, '?review&preview=t', true), { origin: ORIGIN, review: true, preview: 't' })
  // Sutradhar under this site's own address, and nothing else that may stand round the page
  const here = { origin: 'https://m.org' }
  const round = (parent: unknown, office: string | null = '/sutradhar') => officeAround({ parent, location: here } as never, office)
  assert.equal(round({ location: { ...here, pathname: '/sutradhar/clay/review' } }), true)
  assert.equal(round({ location: { ...here, pathname: '/sutradhar/clay/review' } }, null), false)
  assert.equal(round({ location: { ...here, pathname: '/admin' } }), false)
  assert.equal(round({ location: { origin: 'https://other.org', pathname: '/sutradhar' } }), false)
  assert.equal(round({ get location() { throw new Error('another address') } }), false)
  assert.deepEqual(switchesOf(undefined, '?review', true, here.origin), { origin: here.origin, review: true, preview: null })
})

it('lets only Sutradhar frame the gallery, and only when its address is named', async () => {
  const csp = (list: { source: string; headers: { key: string; value: string }[] }[]) => list.filter((r) => r.headers.some((h) => h.key === 'Content-Security-Policy')).map((r) => [r.source, r.headers.find((h) => h.key === 'Content-Security-Policy')!.value])
  const was = await config.headers!()
  assert.deepEqual(csp(was), [['/:path*', "frame-ancestors 'self'"], ['/admin/:path*', "frame-ancestors 'none'"]])
  process.env.NEXT_PUBLIC_SUTRADHAR_ORIGIN = `${ORIGIN} https://other.org`
  assert.deepEqual(await config.headers!(), was)
  process.env.NEXT_PUBLIC_SUTRADHAR_ORIGIN = ORIGIN
  const now = await config.headers!()
  assert.deepEqual(csp(now).at(-1), ['/gallery/:path*', `frame-ancestors 'self' ${ORIGIN}`])
  assert.deepEqual(now.filter((r) => r.source !== '/gallery/:path*'), was)
})

const KIND = ['artworks', 'exhibits', 'infographics', 'videos', 'objects']
it('shows drafts to a signed link, and to no other', async () => {
  process.env.SUTRADHAR_PREVIEW_SECRET = SECRET
  const was = await get()
  const list = KIND.find((k) => (was[k] as Rec[]).length > 1)!
  const [a, b] = was[list] as { id: string; title: string }[]
  await change(list, a.id, 'title', 'Another title')
  await change(list, a.id, 'i18n.hi.title', 'नया')
  await change(list, a.id, 'title', 'Not decided', { state: 'proposed' })
  await change(list, b.id, '', null, { op: 'delete' })
  await change(list, 'brand-new', '', { title: 'New' }, { op: 'create' })
  await change(list, a.id, 'title', 'Of another museum', { museum: 'elsewhere' })
  await change(list, a.id, 'title', 'Of another exhibition', { exhibition: 'elsewhere' })
  await change(list, a.id, '__proto__.polluted', true)
  await change('introduction', 'introduction', 'title', 'A draft title')
  await change('welcome', 'welcome', 'body', 'Come in')
  await change('tour', 'tour', '', { stops: [{ id: 's1', title: 'One' }] }, { op: 'create' })
  await change('tour', 'tour', 'stops[0].title', 'First')
  await change('exhibitions', EX, 'theme.accent', '#123456', { exhibition: null })
  const maker = was.artisans[0]
  if (maker) await change('makers', maker.id as string, 'name', 'Another name', { exhibition: null })

  const d = await get(good())
  assert.equal(d.preview, 'drafts')
  assert.equal((d[list] as Rec[])[0].title, 'Another title')
  assert.equal(((d[list] as Rec[])[0].i18n as { hi: Rec }).hi.title, 'नया')
  assert.ok(!(d[list] as Rec[]).some((x) => x.id === b.id))
  assert.deepEqual((d[list] as Rec[]).at(-1), { title: 'New', id: 'brand-new' })
  assert.deepEqual(d.exhibition, { ...was.exhibition, title: 'A draft title' })
  assert.equal(d.welcome.body, 'Come in')
  assert.deepEqual(d.tour, [{ id: 's1', title: 'First' }])
  assert.equal((d.exhibitionMeta.theme as Rec).accent, '#123456')
  if (maker) assert.equal(d.artisans.find((x) => x.id === maker.id)!.name, 'Another name')
  for (const k of KIND) if (k !== list) assert.deepEqual(d[k], was[k])
  assert.equal(({} as Rec).polluted, undefined)

  const t = sign({ m: SITE.id, e: EX, exp: soon() })
  const bad = {
    'of another museum': sign({ m: 'elsewhere', e: EX, exp: soon() }), 'of another exhibition': sign({ m: SITE.id, e: 'x', exp: soon() }), old: sign({ m: SITE.id, e: EX, exp: soon() - 700 }),
    'for a day': sign({ m: SITE.id, e: EX, exp: soon() + 86400 }), 'without an end': sign({ m: SITE.id, e: EX }), 'of another secret': sign({ m: SITE.id, e: EX, exp: soon() }, SECRET + 'x'), changed: t.replace('v1.', 'v1.A'), one: '1', dots: 'v1..',
  }
  for (const [k, v] of Object.entries(bad)) assert.deepEqual(await get(`?preview=${v}`), { ...was, preview: 'ended' }, k)
  // a secret too short to be one opens nothing
  process.env.SUTRADHAR_PREVIEW_SECRET = 'short'
  assert.equal((await get(`?preview=${sign({ m: SITE.id, e: EX, exp: soon() }, 'short')}`)).preview, 'ended')
  // and nothing of it was kept
  delete process.env.SUTRADHAR_PREVIEW_SECRET
  assert.deepEqual(await get(), was)
})

it('reads the values it declares, and is as it was built without them', async () => {
  const was = await get()
  process.env.SUTRADHAR_VALUES = '1'
  assert.deepEqual(await get(), was)
  const put = (museum: string, scope: string, key: string, v: unknown) => db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [museum, scope, key, JSON.stringify(v)])
  // a whole group in one row (an older form), what is wrong, what is not ours, and what is not for visitors
  await put(SITE.id, 'museum', 'walking', { speed: 2 })
  await put(SITE.id, 'museum', 'walking.run', 99)
  await put(SITE.id, 'museum', 'other', 2)
  await put(SITE.id, 'copies', 'plan', { place: 'secret' })
  await put(SITE.id, 'visitors', 'walking.speed', 2)
  await put(SITE.id, '*', 'walking.speed', 2)
  await put('*', 'clock', 'walking.speed', 2)
  await put('elsewhere', 'museum', 'walking.run', 1.5)
  assert.deepEqual(await get(), was)
  await put(SITE.id, 'museum', 'walking.speed', 2)
  await put('*', '*', 'walking.eyes', 1.4)
  assert.deepEqual(await get(), { ...was, values: [{ scope: '*', key: 'walking.eyes', json: 1.4 }, { scope: 'museum', key: 'walking.speed', json: 2 }] })
  process.env.SUTRADHAR_PREVIEW_SECRET = SECRET
  await change('value', 'walking.run', 'museum', 3, { exhibition: null })
  await change('value', 'light.lamps', 'work:artworks/a.1;hour:night', 0, { exhibition: null })
  await change('value', 'walking.speed', 'museum', null, { exhibition: null, op: 'unset' })
  const drafted = (await get(good())).values!
  assert.deepEqual(drafted, [{ scope: '*', key: 'walking.eyes', json: 1.4 }, { scope: 'museum', key: 'walking.run', json: 3 }, { scope: 'work:artworks/a.1;hour:night', key: 'light.lamps', json: 0 }])
  await change('value', 'light.lamps', '', { id: 'light.lamps', museum: 0.7 }, { exhibition: null, op: 'restore' })
  assert.deepEqual((await get(good())).values!.at(-1), { scope: 'museum', key: 'light.lamps', json: 0.7 })
  await db.run('ALTER TABLE sd_values RENAME TO sd_away')
  const say = console.error
  console.error = () => {}
  try {
    assert.deepEqual(await get(), was)
  } finally {
    console.error = say
    await db.run('ALTER TABLE sd_away RENAME TO sd_values')
  }

  const v = { ...MUSEUM.visitor }
  applyValues(undefined)
  applyValues([{ scope: 'museum', key: 'walking.speed', json: 'fast' }, { scope: 'exhibition:two', key: 'walking.speed', json: 2 }], 'one')
  assert.deepEqual(MUSEUM.visitor, v)
  applyValues([{ scope: 'museum', key: 'walking.speed', json: 1 }, { scope: 'exhibition:two', key: 'walking.speed', json: 2 }, { scope: 'museum', key: 'walking.run', json: 3 }], 'two')
  assert.deepEqual(MUSEUM.visitor, { ...v, walkSpeed: 2, briskSpeed: 3 })
  Object.assign(MUSEUM.visitor, v)
})

it('writes nothing from a page of drafts', async () => {
  const sent: string[] = []
  const w = { location: { href: 'https://m.org/gallery?preview=t', origin: 'https://m.org' }, fetch: async (u: unknown, i?: RequestInit) => (sent.push(`${i?.method ?? 'GET'} ${u instanceof Request ? u.url : String(u)}`), new Response('{}')), navigator: { sendBeacon: (u: string) => (sent.push(`beacon ${u}`), true) } } as unknown as Parameters<typeof page.refuseWrites>[0]
  page.refuseWrites(w)
  assert.equal((await w.fetch('/api/admin/content/tour', { method: 'PUT', body: '{}' })).status, 403)
  assert.equal((await w.fetch(new Request('https://m.org/api/comments', { method: 'POST', body: '{}' }))).status, 403)
  assert.equal(w.navigator.sendBeacon('/api/analytics/events'), true)
  assert.deepEqual(sent, [])
  await w.fetch('/api/content')
  await w.fetch('https://live.example.org/x', { method: 'POST' })
  assert.deepEqual(sent, ['GET /api/content', 'POST https://live.example.org/x'])
})

it('tells its place, look and picture to Sutradhar alone', async () => {
  const said: [Rec, string][] = []
  const heard: ((e: unknown) => void)[] = []
  const el = () => ({ style: {}, setAttribute() {}, append() {}, prepend() {}, getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/jpeg;base64,AAAA', width: 0, height: 0 }) as Rec
  const made: Rec[] = []
  const parent = { postMessage: (m: Rec, to: string) => said.push([m, to]) }
  const g = globalThis as Rec
  g.document = { createElement: () => (made.push(el()), made.at(-1)), body: { append() {} } }
  const { x, z } = MUSEUM.visitor.start
  g.window = {
    parent, addEventListener: (_: string, f: (e: unknown) => void) => heard.push(f),
    __museum: { visitor: { x, z, yaw: -Math.PI / 2, pitch: 0.1 }, store: { getState: () => ({ timeOfDay: 'dusk', tier: 'high', selection: { kind: 'artwork', id: 'a1' } }) } },
    __photo: { grabFrame: async () => ({ width: 2560, height: 1440 }) },
  }
  const settle = () => new Promise((r) => setTimeout(r, 20))
  try {
    page.begin({ origin: ORIGIN, review: true, preview: null })
    assert.deepEqual(said, [[{ sutradhar: 1, museum: SITE.id, type: 'ready' }, ORIGIN]])
    const ask = (o: Rec) => heard.forEach((f) => f({ origin: ORIGIN, source: parent, data: { sutradhar: 1, type: 'look', id: '7' }, ...o }))
    ask({ origin: 'https://other.org' })
    ask({ source: {} })
    ask({ data: { type: 'look' } })
    await settle()
    assert.equal(said.length, 1)
    ask({})
    await settle()
    const [m, to] = said[1]
    const at = m.at as View
    assert.equal(to, ORIGIN)
    assert.equal(m.id, '7')
    assert.ok(at.room, 'the start lies in a room')
    assert.deepEqual({ ...at, room: '' }, { room: '', place: [x, 0, z], look: { yawDeg: 90, pitchDeg: 5.7 }, hour: 'dusk', quality: 'high', record: { type: 'artworks', id: 'a1' }, picture: 'data:image/jpeg;base64,AAAA' })
    ;(made.find((e) => e.textContent === 'Point at this')!.onclick as () => void)()
    await settle()
    assert.equal(said[2][0].type, 'point')
    assert.ok(said.every(([, to2]) => to2 === ORIGIN))
  } finally {
    delete g.window
    delete g.document
  }
})
it('leaves Escape to the museum while something of it is open, and not for a panel that is closed but in the page', async () => {
  const { holdsEscape } = await import('../../src/museum/sutradhar/page')
  const el = (closed: boolean, shown = true) => ({ closest: () => (closed ? {} : null), getClientRects: () => (shown ? [1] : []) })
  const d = (l: object[], more = {}) => ({ querySelectorAll: () => l, ...more }) as unknown as Document
  assert.equal(holdsEscape(d([el(true)])), false)
  assert.equal(holdsEscape(d([el(false, false)])), false)
  assert.equal(holdsEscape(d([el(true), el(false)])), true)
  assert.equal(holdsEscape(d([], { pointerLockElement: {} })), true)
})
