/** What of a picture stays in sight where it is cut (src/museum/sutradhar/focus.ts): as made until it is set for the file, then the same place everywhere. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, it } from 'node:test'

process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'museum-focus-')), 'museum.sqlite')
for (const k of ['DATABASE_URL', 'USE_REMOTE', 'S3_BUCKET', 'VERCEL', 'SUTRADHAR_VALUES']) delete process.env[k]
const { cropped, cutAt, focusOf } = await import('../../src/museum/sutradhar/focus')
const { cleanRows, hold } = await import('../../src/museum/sutradhar/settings')

const row = (json: unknown, scope = 'work:files/pot-1a2b3c4d.webp') => ({ scope, key: 'pictures.focus', json })
const URL_ = 'https://media.example.org/hand-block/pot-1a2b3c4d.webp'
afterEach(() => hold(undefined))

it('takes a place in one file, to three places, and nothing else', () => {
  for (const v of [[0, 0], [1, 1], [0.37, 0.2], [0.285, 0.999], [0.5, 0.5]]) assert.deepEqual(cleanRows([row(v)]), [row(v)])
  for (const v of [null, [], [0.5], [0.5, 0.5, 0.5], [-0.001, 0.5], [0.5, 1.001], [0.12345, 0.5], ['0.5', 0.5], [NaN, 0.5], [null, 0.5], '0.5 0.5', 0.5, { 0: 0.5, 1: 0.5, length: 2 }]) assert.equal(cleanRows([row(v)]), undefined, JSON.stringify(v))
  for (const s of ['museum', '*', 'exhibition:e', 'room:reception', 'work:files/a.webp;lang:hi', 'work:files/a b.webp']) assert.equal(cleanRows([row([0.1, 0.1], s)]), undefined, s)
})

it('writes nothing and cuts in the middle until it is set, and then only for that file', () => {
  const asMade = (url: string | null | undefined) => {
    assert.equal(focusOf(url), undefined)
    assert.deepEqual(Object.keys(cropped(url)), [])
    assert.deepEqual(cutAt(url), [0.5, 0.5])
  }
  for (const u of [URL_, '', null, undefined, '/']) asMade(u)
  hold([row([0.37, 0.2])])
  for (const u of [URL_, `${URL_}?v=2`, `${URL_}#a/b`, '/media/pot-1a2b3c4d.webp', 'pot-1a2b3c4d.webp']) {
    assert.equal(focusOf(u), '37% 20%', u)
    assert.deepEqual(cropped(u), { style: { objectPosition: '37% 20%' } })
    assert.deepEqual(cutAt(u), [0.37, 0.2])
  }
  for (const u of ['/media/other.webp', '/pot-1a2b3c4d.webp/other.webp', '/a.webp?from=/pot-1a2b3c4d.webp', '', null, undefined]) asMade(u)
  hold([row([0.285, 0])])
  assert.equal(focusOf(URL_), '28.5% 0%')
  assert.equal(focusOf(URL_, []), undefined, 'a page of the server goes by its own rows')
})

it('cuts a drawn picture as the page does, and in the middle exactly as before', async () => {
  const drawn: number[][] = []
  const g = globalThis as unknown as Record<string, unknown>, was = g.document
  const ctx = new Proxy({}, { get: (_, k) => (k === 'drawImage' ? (_i: unknown, ...a: number[]) => drawn.push(a) : k === 'createImageData' || k === 'getImageData' ? (...a: number[]) => ({ data: new Uint8ClampedArray(a.at(-1)! * a.at(-2)! * 4) }) : () => ({ addColorStop() {} })), set: () => true })
  // a picture that has come as soon as it is asked for
  const picture = () => {
    const on: Record<string, (this: unknown) => void> = {}
    const el = { naturalWidth: 1001, naturalHeight: 500, addEventListener: (k: string, h: (this: unknown) => void) => void (on[k] = h), removeEventListener() {}, set src(_: string) { setTimeout(() => on.load.call(el)) } }
    return el
  }
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), createElementNS: picture }
  try {
    const { imageAtlas } = await import('../../src/museum/models/textures')
    const cut = async (url: string) => { drawn.length = 0; await imageAtlas([url], 1, 64); return drawn.find((a) => a.length === 8)!.slice(0, 4) }
    assert.deepEqual(await cut('/media/plain.webp'), [(1001 - 500) / 2, 0, 500, 500])
    hold([row([0.25, 0.9])])
    assert.deepEqual(await cut('/media/pot-1a2b3c4d.webp'), [(1001 - 500) * 0.25, 0, 500, 500])
  } finally {
    g.document = was
  }
})

it('gives the home page what is set for its pictures, from the rows it has', async () => {
  const { db } = await (await import('../../src/server/services')).services()
  const { SITE } = await import('../../src/site')
  const { forget } = await import('../../src/server/sutradhar')
  const { homePage } = await import('../../app/landing/homePage')
  const plain = await homePage('en')
  assert.equal(plain.focus('/brand/landing/court.jpg'), undefined)
  await db.run('CREATE TABLE sd_values (museum TEXT, scope TEXT, key TEXT, json TEXT)')
  await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'work:files/court.jpg', 'pictures.focus', '[0.1,0.75]'])
  process.env.SUTRADHAR_VALUES = '1'
  forget()
  try {
    const h = await homePage('hi')
    assert.deepEqual([h.focus('/brand/landing/court.jpg'), h.focus('/brand/landing/hero.jpg'), h.focus(null)], ['10% 75%', undefined, undefined])
  } finally {
    delete process.env.SUTRADHAR_VALUES
    forget()
    await (db as unknown as { close?: () => unknown }).close?.()
  }
})

it('asks for it wherever visitors see a picture that is cut', () => {
  const root = path.resolve(import.meta.dirname, '../..'), read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8')
  const asks: [string, RegExp, number][] = [
    ['app/page.tsx', /\{\.\.\.(kept|cut)\(/g, 8], ['app/landing/HeroMedia.tsx', /\{\.\.\.cut\}/g, 2], ['app/makers/[id]/page.tsx', /\{\.\.\.cut\}/g, 1],
    ['src/museum/ui/MakerCard.tsx', /\{\.\.\.cropped\(/g, 1], ['src/museum/ui/Social.tsx', /\{\.\.\.cropped\(/g, 1],
    ['src/museum/models/textures.ts', /= cutAt\(/g, 1], ['src/museum/models/printStudio.tsx', /= cutAt\(/g, 1], ['src/museum/media/VideoScreen.tsx', /cutAt\(/g, 1],
  ]
  for (const [f, mark, n] of asks) assert.equal(read(f).match(mark)?.length, n, f)
  // a new rule that cuts pictures belongs in the list above
  const cuts = (f: string) => read(f).match(/object-fit: cover/g)?.length ?? 0
  assert.deepEqual(['app/landing/landing.css', 'src/museum/ui/MakerCard.css', 'src/museum/ui/standalone.css', 'src/styles.css'].map(cuts), [3, 1, 1, 1])
})
