/** The names on the signs of the rooms: one size for all of a sign, no more than two lines, and no name squeezed until it cannot be read. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOW, signRows } from '../../src/museum/amenities/signLines'
import { SIGNS } from '../../src/museum/config/amenities'
import { LANGS, loadWords } from '../../src/museum/i18n/core'
import { airy } from '../../src/museum/i18n/paint'
import { zoneName } from '../../src/museum/i18n/zones'

/** Half its height for every letter and every sign that takes room of its own: a rough measure, the canvas measures the real letters. */
const width = (s: string) => [...s.replace(/[\p{Mn}\u200c\u200d]/gu, '')].length * 0.5
/** Room and size as in signTextures.ts, in the pixels of its canvas. */
const TOTEM = { room: 176, px: 40 }
const PLAQUE = { room: 442, px: 72 }

test('every name in every language stands on its sign in a size that can be read', async () => {
  for (const { id: lang } of LANGS) {
    await loadWords(lang)
    for (const sign of SIGNS) {
      const { room, px: full } = sign.kind === 'totem' ? TOTEM : PLAQUE
      const px = full / airy(lang)
      const rows = signRows(sign.lines.map((l) => ({ full: zoneName(l.zone, lang), short: zoneName(l.zone, lang, true) })), width, room, px)
      assert.equal(rows.length, sign.lines.length)
      assert.equal(new Set(rows.map((r) => r.size)).size, 1, `${lang} ${sign.id}: not all in one size`)
      for (const r of rows) {
        const said = `${lang} ${sign.id}: ${r.lines.join(' / ')}`
        assert.ok(r.lines.length <= 2, said)
        assert.ok(r.size >= px * LOW - 1e-6, `${said} is too small`)
        for (const l of r.lines) assert.ok(width(l) * r.size <= room + 1e-6, `${said} is too wide`)
      }
    }
  }
})

test('a long name is broken in the middle, and its short form comes last', () => {
  const names = (full: string, short = full) => [{ full, short }]
  assert.deepEqual(signRows(names('Shop'), width, 100, 20), [{ lines: ['Shop'], size: 20 }])
  assert.deepEqual(signRows(names('Reading Room & Library'), width, 110, 20)[0].lines, ['Reading Room', '& Library'])
  assert.deepEqual(signRows(names('A theatre with pictures and sound all round', 'Theatre'), width, 100, 20)[0].lines, ['Theatre'])
  const [word] = signRows(names('Unbreakableunbreakable'), width, 100, 20)
  assert.ok(word.lines.length === 1 && Math.abs(width(word.lines[0]) * word.size - 100) < 1e-6)
})
