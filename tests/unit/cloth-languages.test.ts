/** How the museum speaks: the words of a language come when it is chosen, numbers and days follow it, and what has no translation stays as it was written. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayIn, format, hasWords, inWords, LANGS, loadWords, loc, numberIn, say, translate, wordsOf } from '../../src/museum/i18n/core'
import { en } from '../../src/museum/i18n/en'
import { linkIn } from '../../src/museum/i18n/link'
import { pages } from '../../src/museum/i18n/more/pages'
import { isSaid } from '../../src/museum/api/said'
import { HttpError } from '../../src/server/util'
import { tell } from '../../src/server/tell'

test('a language is fetched once, when it is asked for, and speaks English until then', async () => {
  assert.equal(translate('bn', 'hud.help'), en['hud.help'])
  assert.ok(!hasWords('bn'))
  const [a, b] = await Promise.all([loadWords('bn'), loadWords('bn')])
  assert.equal(a, b)
  assert.ok(hasWords('bn'))
  assert.notEqual(translate('bn', 'hud.help'), en['hud.help'])
})

test('every language of the menu can be fetched', async () => {
  for (const l of LANGS) assert.ok(await loadWords(l.id), l.id)
})

test('numbers are written in the figures of the language, names and texts stay', async () => {
  assert.equal(numberIn('bn', 12), '১২')
  assert.equal(numberIn('hi', 12), '12')
  assert.equal(format('{n} of {all}, {name}', { n: 3, all: 10, name: 'Room 4' }, 'bn'), '৩ of ১০, Room 4')
  assert.equal(format('{n}', { n: 2026 }), '2026')
  assert.equal(format('{lost}', { n: 1 }), '{lost}')
  assert.equal(dayIn('en', new Date(2026, 0, 3)), '3 January 2026')
})

test('a text beside a work: its own translation, else the one by its English, else the English', async () => {
  await loadWords('hi')
  const words = wordsOf('hi').works
  words['Clay lamp for a test'] = 'दीया'
  try {
    assert.equal(loc({ title: 'Clay lamp for a test' }, 'title', 'hi'), 'दीया')
    assert.equal(loc({ title: 'Clay lamp for a test', i18n: { hi: { title: 'मिट्टी का दीया' } } }, 'title', 'hi'), 'मिट्टी का दीया')
    assert.deepEqual(loc({ steps: ['Clay lamp for a test', 'Unknown'] }, 'steps', 'hi'), ['दीया', 'Unknown'])
    assert.equal(loc({ title: 'A curator changed this' }, 'title', 'hi'), 'A curator changed this')
    assert.equal(inWords('en', 'Clay lamp for a test'), 'Clay lamp for a test')
  } finally {
    delete words['Clay lamp for a test']
  }
  assert.equal(say('en', pages, 'label.of', { title: 'Pot' }), 'QR label for Pot')
})

test('links carry the language on, and English ones stay as they are', () => {
  assert.equal(linkIn('hi')('/gallery?autostart&tour'), '/gallery?autostart&tour&lang=hi')
  assert.equal(linkIn('hi')('/gallery#zone=atlas'), '/gallery?lang=hi#zone=atlas')
  assert.equal(linkIn('en')('/guide'), '/guide')
  assert.equal(linkIn('xx')('/guide'), '/guide')
  assert.equal(linkIn('hi')('https://example.org/'), 'https://example.org/')
})

test('the server refuses with a sentence and its key', () => {
  assert.throws(
    () => tell(401, 'said.signIn'),
    (e: unknown) => e instanceof HttpError && e.status === 401 && e.message === en['said.signIn'] && isSaid(e.body?.key),
  )
  assert.ok(!isSaid('hud.help'))
  assert.ok(!isSaid('said.nothing'))
})
