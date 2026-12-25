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
const { cleanValues, hold, refusal, setting, SETTINGS, wrong } = await import('../../src/museum/sutradhar/settings')
const { TOUR } = await import('../../src/museum/config/tour')

const root = path.resolve(import.meta.dirname, '../..')
const groups = Object.entries(SETTINGS) as unknown as [keyof typeof SETTINGS, { fields: Record<string, { built: unknown; kind: string }> }][]
const files = (d: string): string[] => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []))
const code = new Map([...files('src'), ...files('app')].map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]))
afterEach(() => hold(undefined))

it('reads every setting it offers', () => {
  const all = [...code].filter(([f]) => !f.endsWith('sutradhar/settings.ts')).map(([, s]) => s).join('\n')
  for (const [g, { fields }] of groups) for (const f of Object.keys(fields)) {
    const read = g === 'search' ? all.includes(`w.${f}`) : all.includes(`setting('${g}', '${f}')`)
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

it('takes only what it can use, and says what is wrong', () => {
  assert.equal(cleanValues({}), undefined)
  assert.equal(cleanValues({ walking: { speed: 9, run: '2', eyes: NaN, click: 0 }, nothing: { a: 1 }, light: null, toString: {} }), undefined)
  assert.deepEqual(cleanValues({ walking: { speed: 2, more: 1 }, quality: { start: 'low', shadows: false }, visit: { map: 'round' } }), { walking: { speed: 2 }, quality: { start: 'low', shadows: false } })
  assert.equal(refusal('walking', { id: 'walking', speed: 1, run: 2 }), null)
  assert.equal(refusal('walking', { speed: 2.5, run: 1 })?.field, 'run')
  assert.equal(refusal('walking', { height: 1 })?.field, 'height')
  assert.equal(refusal('works', { listen: 'yes' })?.field, 'listen')
  assert.equal(refusal('nothing', {})?.field, '')
  for (const bad of ['//other.org/a.jpg', 'javascript:alert(1)', 'http://other.org/a.jpg', '/a b.jpg', '/a".jpg']) assert.equal(refusal('search', { picture: bad })?.field, 'picture', bad)
  assert.equal(refusal('search', { picture: '/brand/og-image.jpg', title: 'A' }), null)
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
    const at = (start: string) => (hold({ quality: { start } }), detectInitialTier())
    assert.deepEqual(['auto', 'low', 'medium', 'high', 'ultra'].map(at), ['high', 'low', 'medium', 'high', 'high'])
    coarse = true
    assert.deepEqual(['auto', 'low', 'ultra'].map(at), ['medium', 'low', 'medium'])
  } finally {
    delete g.window
    delete g.document
  }
})

it('asks for the words of search engines only when that is switched on', async () => {
  const { searchWords } = await import('../../src/server/sutradhar')
  const { db } = await (await import('../../src/server/services')).services()
  const { SITE } = await import('../../src/site')
  assert.deepEqual(await searchWords({}), {})
  await db.run('CREATE TABLE sd_values (museum TEXT, scope TEXT, key TEXT, json TEXT)')
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', ['other', 'museum', 'search', '{"title":"Another museum"}'])
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'museum', 'search', '{"title":"Ours","picture":"//bad"}'])
  assert.deepEqual(await searchWords({ SUTRADHAR_VALUES: '1' }), { title: 'Ours' })
  await (db as unknown as { close?: () => unknown }).close?.()
})
