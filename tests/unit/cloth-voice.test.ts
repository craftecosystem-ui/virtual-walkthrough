import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LANGUAGES } from '../../src/museum/i18n/languages'
import { speaks } from '../../src/museum/ui/voice'

test('a voice reads only its own language, in its own script', () => {
  for (const l of LANGUAGES) for (const m of LANGUAGES) assert.equal(speaks(m.tag, l.id), l.id === m.id, `${m.tag} for ${l.id}`)
  for (const [voice, l, yes] of [['hi_IN', 'hi', true], ['bn-BD', 'bn', true], ['ur-PK', 'ur', true], ['pa-PK', 'pa', false], ['pa-Arab-PK', 'pa', false], ['pa-IN', 'pa', true], ['mni-Beng-IN', 'mni', false], ['ks-Deva-IN', 'ks', false], ['ksh-DE', 'ks', false], ['sa-IN', 'sat', false], ['en-GB', 'en', true]] as const) assert.equal(speaks(voice, l), yes, `${voice} for ${l}`)
})
