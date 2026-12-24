/** A page says its language and direction on <html>, where a screen reader looks, before anything is spoken. */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { LANGUAGES } from '../../src/museum/i18n/languages'
import { saying } from '../../src/museum/i18n/saying'

test('the page sets lang and dir of <html> while it is read, in every language', () => {
  for (const l of LANGUAGES) {
    const document = { documentElement: { lang: 'en', dir: '' } }
    new Function('document', saying(l.tag, l.dir))(document)
    assert.deepEqual(document.documentElement, { lang: l.tag, dir: l.dir }, l.name)
  }
})

test('every page that knows its language says it so', () => {
  const pages = readdirSync('app', { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.tsx') && !f.startsWith('admin') && !f.startsWith('landing/'))
  const told = pages.filter((f) => /<(main|div)[^>]* lang=\{[^>]* dir=\{/.test(readFileSync(`app/${f}`, 'utf8')))
  assert.ok(told.length >= 6, told.join(' '))
  for (const f of told) assert.match(readFileSync(`app/${f}`, 'utf8'), /<PageLang tag=/, f)
})
