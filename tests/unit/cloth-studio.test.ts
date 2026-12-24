/** What is named by its id has its name in en.ts, and what a museum's record says is shown in the figures of the language. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ARTWORKS } from '../../src/museum/config/artworks'
import { ZONES } from '../../src/museum/config/layout'
import { en } from '../../src/museum/i18n/en'
import { AS_RECORDED, recordIn } from '../../src/museum/i18n/record'
import { BLOCKS, COLOURWAYS, DYES, GROUNDS, nameOf } from '../../src/museum/studio/palette'

test('every block, dye, ground and colourway of the studio has a name', () => {
  for (const [kind, list] of [['block', BLOCKS], ['dye', DYES], ['ground', GROUNDS], ['way', COLOURWAYS]] as const) for (const { id } of list) assert.ok(`print.${kind}.${id}` in en, `${kind} ${id}`)
  assert.equal(nameOf('dye', 'madder', 'en'), 'Madder red')
})

test('every room and every light has a name', () => {
  for (const z of ZONES) assert.ok(`zone.${z.id}` in en && `zone.${z.id}.short` in en, z.id)
  for (const value of ['morning', 'midday', 'golden', 'dusk', 'night']) assert.ok(`time.${value}` in en && `time.${value}Note` in en, value)
})

test('the record of a museum piece: the size in the figures of the language, numbers and credit lines as they were written', () => {
  const record = { Size: '267.3 × 188 cm', 'Object number': '2015.586', Credit: 'Gift of A. Parsons', Record: 'https://example.org/1' }
  assert.deepEqual(recordIn('en', record), Object.entries(record))
  const bn = Object.fromEntries(recordIn('bn', record).map(([, v], i) => [i, v]))
  assert.equal(bn[0], '২৬৭.৩ × ১৮৮ cm')
  assert.deepEqual([bn[1], bn[2], bn[3]], ['2015.586', 'Gift of A. Parsons', 'https://example.org/1'])
  const sizes = ARTWORKS.flatMap((a) => (a.metadata?.Size ? [a.metadata.Size] : []))
  assert.ok(sizes.length > 0)
  for (const s of sizes) assert.notEqual(recordIn('bn', { Size: s })[0][1], s, `${s}: not read as a size`)
  assert.ok(AS_RECORDED.length)
})
