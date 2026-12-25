/**
 * Sutradhar under /sutradhar of this site (next.config.ts, src/museum/office.ts, public/sw.js): there only when SUTRADHAR_URL names it.
 * Without the setting the site is as it was; with it the requests are handed on whole, and this site neither keeps nor marks them.
 * The configuration is read in programs of their own, as a build reads it; paths are matched by Next's own matcher.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'

const need = createRequire(import.meta.url)
const { getPathMatch } = need('next/dist/shared/lib/router/utils/path-match') as { getPathMatch: (p: string, o: object) => (path: string) => Record<string, unknown> | false }
const { prepareDestination } = need('next/dist/shared/lib/router/utils/prepare-destination') as { prepareDestination: (a: object) => { parsedDestination: { hostname: string; pathname: string }; newUrl: string } }
interface Rule { source: string; destination: string; headers: { key: string; value: string }[] }
interface Read { env?: Record<string, string>; rewrites: { beforeFiles: Rule[]; afterFiles: Rule[]; fallback: Rule[] }; headers: Rule[]; robots: { rules: { disallow: string[] }[] }; office: string | null }

/** `url`: what SUTRADHAR_URL is when the site is built. */
function built(url?: string): { ok: boolean; said: string; read: Read } {
  const env: NodeJS.ProcessEnv = { ...process.env, SUTRADHAR_URL: url ?? '' }
  if (url === undefined) delete env.SUTRADHAR_URL
  delete env.NEXT_PUBLIC_SUTRADHAR_HERE
  const code = `const c = (await import('./next.config.ts')).default; Object.assign(process.env, c.env ?? {}); const robots = (await import('./app/robots.ts')).default(), { OFFICE } = await import('./src/museum/office.ts');
console.log('@' + JSON.stringify({ env: c.env, rewrites: await c.rewrites(), headers: await c.headers(), robots, office: OFFICE }))`
  const r = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { env, encoding: 'utf8' })
  return { ok: r.status === 0, said: r.stderr, read: r.status === 0 ? (JSON.parse(r.stdout.slice(r.stdout.indexOf('@') + 1)) as Read) : (null as never) }
}
const opts = { removeUnnamedParams: true, strict: true }
const on = built('https://office.example.org'), off = built()
const security = (r: Read) => r.headers.find((h) => h.headers.some((x) => x.value === "frame-ancestors 'self'"))!.source

test('without the setting nothing is different', () => {
  assert.ok(off.ok, off.said)
  const r = off.read
  assert.equal(r.env, undefined); assert.equal(r.office, null); assert.deepEqual(r.rewrites.beforeFiles, []); assert.equal(security(r), '/:path*')
  assert.doesNotMatch(JSON.stringify(r), /sutradhar/i)
  assert.deepEqual(built('').read, r, 'an empty setting is none')
})
test('with it /sutradhar and all below go to the one deployment, and nothing else does', () => {
  assert.ok(on.ok, on.said)
  const r = on.read, rules = r.rewrites.beforeFiles, taker = (p: string) => rules.find((x) => getPathMatch(x.source, opts)(p))
  // an empty :path* would become "/sutradhar/" on Vercel, and go round for ever
  assert.deepEqual(rules.map((x) => x.source), ['/sutradhar', '/sutradhar/:path+']); assert.equal(rules[0].destination, 'https://office.example.org/sutradhar'); assert.equal(r.office, '/sutradhar'); assert.deepEqual(r.env, { NEXT_PUBLIC_SUTRADHAR_HERE: '1' })
  for (const p of ['/sutradhar', '/sutradhar/stone/content', '/sutradhar/_next/static/a.js', '/sutradhar/api/v1/me']) {
    const rule = taker(p); assert.ok(rule, p)
    const params = getPathMatch(rule.source, opts)(p) || {}
    const to = prepareDestination({ appendParamsToQuery: false, destination: rule.destination, params, query: {} })
    assert.equal(to.parsedDestination.hostname, 'office.example.org'); assert.equal(to.newUrl, p)
  }
  for (const p of ['/', '/gallery', '/admin', '/sutradhars', '/api/content', '/x/sutradhar']) assert.equal(taker(p), undefined, p)
  assert.deepEqual({ ...r.rewrites, beforeFiles: [] }, off.read.rewrites)
})
test('its pages keep their own headers, every other page has this site’s', () => {
  const r = on.read, was = off.read
  for (const p of ['/sutradhar', '/sutradhar/stone', '/sutradhar/api/v1/me']) for (const h of r.headers) assert.equal(getPathMatch(h.source, opts)(p), false, `${h.source} on ${p}`)
  // this site switches the microphone off, and makers record in Sutradhar
  const mute = r.headers.filter((h) => h.headers.some((x) => x.key === 'Permissions-Policy' && x.value.includes('microphone=()'))); assert.equal(mute.length, 1); assert.equal(getPathMatch(mute[0].source, opts)('/sutradhar/hand-block/stories'), false); assert.ok(getPathMatch(mute[0].source, opts)('/gallery'))
  for (const p of ['/', '/gallery', '/admin', '/admin/x/y', '/sutradhars', '/api/content', '/sw.js', '/a/sutradhar']) assert.ok(getPathMatch(security(r), opts)(p), p)
  assert.deepEqual(r.headers.map((h) => h.headers), was.headers.map((h) => h.headers)); assert.deepEqual(r.headers.slice(1), was.headers.slice(1))
  assert.deepEqual(r.robots.rules[0].disallow, [...was.robots.rules[0].disallow, '/sutradhar'])
})
test('an address that is not one stops the build, and is not repeated in what it says', () => {
  for (const u of ['http://office.example.org', 'https://office.example.org/', 'https://office.example.org/sutradhar', 'office.example.org', 'https://a.org https://b.org', 'https://u:p@office.example.org']) { const b = built(u); assert.ok(!b.ok, u); assert.match(b.said, /SUTRADHAR_URL must be/) }
})
test('the offline copy leaves Sutradhar alone', () => {
  const heard: Record<string, (e: unknown) => void> = {}, here = 'https://museum.example.org'
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self: { addEventListener: (k: string, f: (e: unknown) => void) => { heard[k] = f }, location: { origin: here }, clients: {} }, URL, caches: { open: async () => ({ match: async () => undefined, put: async () => {}, keys: async () => [] }) }, fetch: async () => new Response(''), console })
  const taken = (path: string, o: object = {}) => { let t = false; heard.fetch({ request: { method: 'GET', url: here + path, mode: 'navigate', destination: 'document', headers: new Headers(), ...o }, respondWith: (p: Promise<unknown>) => { t = true; void p.catch?.(() => {}) }, waitUntil() {} }); return t }
  for (const p of ['/sutradhar', '/sutradhar/stone', '/sutradhar/api/v1/me', '/sutradhar/_next/static/a.js']) assert.equal(taken(p), false, p)
  assert.equal(taken('/sutradhar/letters.woff2', { mode: 'cors', destination: 'font' }), false)
  for (const p of ['/gallery', '/sutradhars', '/api/content']) assert.equal(taken(p), true, p)
})
test('its words say which language they are in', async () => {
  const { openInSutradhar } = await import('../../src/museum/office')
  for (const id of ['en', 'hi', 'bn', 'ta']) { const w = openInSutradhar(id); assert.ok(w.words); assert.equal(/[a-z]/i.test(w.words), w.lang === 'en', id); assert.ok(w.lang === id || w.lang === 'en') }
})
