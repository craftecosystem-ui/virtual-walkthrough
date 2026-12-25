/**
 * What curators can set in Sutradhar (src/museum/sutradhar/settings.ts). Pins that every setting is really read, that with
 * nothing set the museum is as it was made, that nothing wrong gets in, and that no module reads one before it is there.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, it } from 'node:test'
import * as esbuild from 'esbuild'

process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'museum-settings-')), 'museum.sqlite')
for (const k of ['DATABASE_URL', 'USE_REMOTE', 'S3_BUCKET', 'VERCEL', 'SUTRADHAR_VALUES']) delete process.env[k]
const { cleanRows, hold, LINES, REACH, setting, SETTINGS, settingsTurn, stand, wrong } = await import('../../src/museum/sutradhar/settings')
const { TOUR } = await import('../../src/museum/config/tour')

const root = path.resolve(import.meta.dirname, '../..')
const groups = Object.entries(SETTINGS) as unknown as [keyof typeof SETTINGS, { fields: Record<string, { built: unknown; kind: string }> }][]
const files = (d: string): string[] => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []))
const code = new Map([...files('src'), ...files('app')].map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]))
afterEach(() => hold(undefined))

it('reads every setting it offers', () => {
  const all = [...code].filter(([f]) => !f.endsWith('sutradhar/settings.ts')).map(([, s]) => s).join('\n')
  for (const [g, { fields }] of groups) for (const f of Object.keys(fields)) {
    const read = g === 'search' ? all.includes(`w.${f}`) : all.includes(`setting('${g}', '${f}'`)
    assert.ok(read, `nothing reads ${g}.${f}`)
  }
})

it('is the museum as it was made when nothing is set', () => {
  for (const [g, { fields }] of groups) for (const [f, x] of Object.entries(fields)) {
    assert.equal(setting(g, f as never), x.built)
    assert.equal(wrong(x as never, x.built), null, `${g}.${f}: what was made is not allowed`)
  }
  assert.equal(SETTINGS.sound.fields.pace.built, TOUR.narrationRate)
  for (const [g, { fields }] of groups) for (const [f, x] of Object.entries(fields)) if (x.kind === 'number' && !['walking', 'sound'].includes(g)) assert.ok([0, 1, 2].includes(x.built as number), `${g}.${f}`)
})

/** One value for the whole museum, or at another scope. */
const row = (key: string, json: unknown, scope = 'museum') => ({ scope, key, json })

it('takes only what it can use, one value for each line', () => {
  assert.equal(cleanRows(undefined), undefined)
  assert.equal(cleanRows({ walking: { speed: 2 } }), undefined)
  const none = [row('walking', { speed: 2 }), row('walking.speed', 9), row('walking.run', '2'), row('walking.eyes', NaN), row('walking.click', 0), row('nothing.a', 1), row('toString', 1), row('visit.map', 'round'), row('light.lamps', null), row('light.lamps', 1, 'room'), row('light.lamps', 1, 'room:a;quality:low;hour:night'), row('walking.speed', 2, 'room:a'), null, 3]
  assert.equal(cleanRows(none), undefined)
  const good = [row('walking.speed', 2), row('walking.speed', 1.5, 'exhibition:e'), row('light.lamps', 0, 'work:artworks/a.1;hour:night'), row('light.lamps', 1.2, '*'), row('quality.shadows', false, 'museum;quality:low')]
  assert.deepEqual(cleanRows([...none, ...good]), good)
  for (const bad of ['//other.org/a.jpg', 'javascript:alert(1)', 'http://other.org/a.jpg', '/a b.jpg', '/a".jpg']) assert.equal(cleanRows([row('search.picture', bad)]), undefined, bad)
  assert.ok(cleanRows([row('search.picture', '/brand/og-image.jpg')]))
  for (const k of Object.keys(REACH)) assert.ok(LINES.has(k), k)
})

it('finds the nearest value as Sutradhar does', async () => {
  const { nearest, nearness } = await import('../../src/museum/sutradhar/reach')
  const cases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'reach.cases.json'), 'utf8')) as { at: object; nearness: [string, number][]; nearest: { why: string; rows: [string, string, unknown][]; gives: unknown }[] }
  for (const [scope, n] of cases.nearness) assert.equal(nearness(scope, cases.at), n, scope)
  for (const c of cases.nearest) assert.deepEqual(nearest(c.rows.map(([scope, key, json]) => ({ scope, key, json })), 'k', cases.at)?.json ?? null, c.gives, c.why)
})

it('goes by where the visitor is, and by the place that is asked for', () => {
  const t = settingsTurn()
  stand({ room: 'a', hour: 'night' })
  assert.equal(settingsTurn(), t, 'with nothing set, nothing is asked again')
  hold([row('light.lamps', 0.5), row('light.lamps', 0.8, 'room:b'), row('light.lamps', 0, 'work:artworks/x'), row('light.sun', 1.5, 'museum;hour:dusk')])
  assert.equal(setting('light', 'lamps'), 0.5)
  assert.equal(setting('light', 'lamps', { room: 'b' }), 0.8)
  assert.equal(setting('light', 'lamps', { room: 'b', work: { type: 'artworks', id: 'x' } }), 0)
  assert.equal(setting('light', 'sun'), 1)
  const before = settingsTurn()
  stand({ room: 'b', hour: 'dusk' })
  assert.notEqual(settingsTurn(), before)
  assert.equal(setting('light', 'lamps'), 0.8)
  assert.equal(setting('light', 'sun'), 1.5)
})

it('lets a lamp follow its work, else the room it shines into; unset it stays exactly as made', async () => {
  const { lampShare } = await import('../../src/museum/sutradhar/lamps')
  const { glide } = await import('../../src/museum/sutradhar/glide')
  const { ZONES, zoneAt } = await import('../../src/museum/config/layout')
  const lamp = (x: number, z: number, id?: string) => ({ target: [x, 1, z] as [number, number, number], works: id ? [{ type: 'artworks', id }] : [] })
  const spots = Array.from({ length: 4000 }, (_, i) => [((i % 80) - 40) * 1.5, (Math.floor(i / 80) - 25) * 2] as const)
  const [x, z] = spots.find(([a, b]) => zoneAt(a, b))!
  const room = zoneAt(x, z)!.id
  assert.ok(ZONES.some((r) => r.id === room))
  const plain = lamp(x, z)
  for (let i = 0; i < 3; i++) assert.deepEqual([lampShare(plain, 0.016).strength, lampShare(plain, 0.016).warmth, lampShare(plain, 0.016).width], [1, 0, 1])
  hold([row('light.lamps', 0.5, `room:${room}`), row('light.lamps', 2, 'work:artworks/x')])
  assert.equal(lampShare(lamp(x, z), 0.016).strength, 0.5)
  assert.equal(lampShare(lamp(x, z, 'x'), 0.016).strength, 2)
  assert.equal(lampShare(lamp(x, z, 'y'), 0.016).strength, 0.5)
  // the lamp that burnt before goes there softly, and arrives
  const first = lampShare(plain, 0.016).strength
  assert.ok(first < 1 && first > 0.9)
  for (let i = 0; i < 400; i++) lampShare(plain, 0.016)
  assert.equal(lampShare(plain, 0.016).strength, 0.5)
  const one = glide(() => 1)
  for (let i = 0; i < 5; i++) assert.equal(one(0.016), 1)
})

it('has the values before anything of the scene asks for them', async () => {
  // what content.ts and what it opens for Sutradhar bring along at once, without what they fetch later
  for (const entry of ['src/museum/content/content.ts', 'src/museum/sutradhar/page.ts', 'src/museum/utils/errorReporter.ts']) {
    const r = await esbuild.build({ absWorkingDir: root, entryPoints: [entry], bundle: true, write: false, metafile: true, format: 'esm', splitting: true, outdir: 'out', platform: 'browser', packages: 'external', loader: { '.css': 'empty' }, logLevel: 'silent' })
    const seen = new Set<string>()
    const go = (f: string) => {
      if (seen.has(f)) return
      seen.add(f)
      for (const i of r.metafile.inputs[f]?.imports ?? []) if (i.kind !== 'dynamic-import' && !i.external) go(i.path)
    }
    go(entry)
    const early = [...seen].filter((f) => !/sutradhar\/(settings|values|season)\.ts$/.test(f) && /\bsetting\(/.test(code.get(f) ?? ''))
    assert.deepEqual(early, [], `${entry} brings modules that read settings`)
  }
})

it('starts at the curators’ quality, but never above what the device can do', async () => {
  const g = globalThis as unknown as Record<string, unknown>
  const { detectInitialTier } = await import('../../src/museum/config/quality')
  let coarse = false
  g.window = { matchMedia: (q: string) => ({ matches: /coarse/.test(q) && coarse }), screen: { width: 1920, height: 1080 } }
  // no graphics: the chip is not known, and Auto may go up to High
  g.document = { createElement: () => ({ getContext: () => null }) }
  try {
    const at = (start: string) => (hold([row('quality.start', start)]), detectInitialTier())
    assert.deepEqual(['auto', 'low', 'medium', 'high', 'ultra'].map(at), ['high', 'low', 'medium', 'high', 'high'])
    coarse = true
    assert.deepEqual(['auto', 'low', 'ultra'].map(at), ['medium', 'low', 'medium'])
  } finally {
    delete g.window
    delete g.document
  }
})

it('asks for the words of search engines only when that is switched on, and gives each language those set for it', async () => {
  const { searchWords } = await import('../../src/server/sutradhar')
  const { db } = await (await import('../../src/server/services')).services()
  const { SITE } = await import('../../src/site')
  assert.deepEqual(await searchWords('en', undefined, {}), {})
  await db.run('CREATE TABLE sd_values (museum TEXT, scope TEXT, key TEXT, json TEXT)')
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', ['other', 'museum', 'search.title', '"Another museum"'])
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'museum', 'search.title', '"Ours"'])
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'museum', 'search.picture', '"//bad"'])
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'exhibition:two', 'search.title', '"The second"'])
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', ['*', '*', 'search.description', '"Of all"'])
  for (const [scope, key, v] of [
    ['museum;lang:ur', 'title', 'For Urdu'], ['museum;lang:ur', 'description', 'Described in Urdu'], ['exhibition:two;lang:ur', 'title', 'The second for Urdu'], ['exhibition:two;lang:en', 'title', 'The second in English'],
    ['museum;lang:ur;hour:night', 'title', 'Not a place for it'], ['museum;lang:hi', 'picture', '/brand/hindi.jpg'],
  ]) await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, scope, `search.${key}`, JSON.stringify(v)])
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', ['*', '*', 'search.picture', '"/brand/theirs.jpg"'])
  const on = { SUTRADHAR_VALUES: '1' }, picture = '/brand/theirs.jpg'
  assert.deepEqual(await searchWords('en', undefined, on), { title: 'Ours', description: 'Of all', picture })
  assert.deepEqual(await searchWords('en', 'two', on), { title: 'The second in English', description: 'Of all', picture })
  assert.deepEqual(await searchWords('ur', undefined, on), { title: 'For Urdu', description: 'Described in Urdu', picture })
  assert.deepEqual(await searchWords('ur', 'two', on), { title: 'The second for Urdu', description: 'Described in Urdu', picture })
  const { linkCard } = await import('../../app/linkCard')
  const { spoken } = await import('../../src/museum/i18n/page')
  const { LANGS } = await import('../../src/museum/i18n/core')
  assert.equal(LANGS.length, 23)
  for (const { id } of LANGS) {
    const s = await spoken(Promise.resolve({ lang: id })), w = await searchWords(id, undefined, on), card = linkCard(w, s).openGraph as { title: string; images: { url: string }[] }
    if (id !== 'en' && id !== 'ur') assert.deepEqual(w, { picture }, id)
    assert.equal(card.title, id === 'en' ? 'Ours' : id === 'ur' ? 'For Urdu' : s.t('site.title'), id)
    assert.equal(card.images[0].url, picture, id)
  }
  await (db as unknown as { close?: () => unknown }).close?.()
})
