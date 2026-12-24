/** The words of the museum in every language: each text has a key, each translation belongs to the English of today, and a half language is never shown. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
// @ts-expect-error a plain script
import { faults as faultsOf } from '../../scripts/words/faults.mjs'
// @ts-expect-error a plain script
import { loose } from '../../scripts/words/loose.mjs'
import { bn } from '../../src/museum/i18n/bn'
import { isLang, LANGS } from '../../src/museum/i18n/core'
import { en } from '../../src/museum/i18n/en'
import { hi } from '../../src/museum/i18n/hi'
import { isLanguage, LANGUAGES, OTHERS, type AltLang, type Language } from '../../src/museum/i18n/languages'
import { more, PARTS } from '../../src/museum/i18n/more'
import { NOTES } from '../../src/museum/i18n/more/notes'
import { workTexts } from '../../src/museum/i18n/works'

const faults = faultsOf as (en: string, t: unknown, l: Language) => string[]
type Flat = Record<string, string>
type Part = 'text' | 'more' | 'works'
const WORKS = workTexts()
/** Every text a translator is given, by part and key, as it stands today. */
const TODAY: Record<Part, Flat> = { text: en, more, works: Object.fromEntries(WORKS.map((w) => [w.en, w.en])) }
/** What stood here before the languages had files of their own. */
const FIRST: Partial<Record<AltLang, Partial<Record<Part, Flat>>>> = {
  hi: { text: hi as Flat, works: Object.fromEntries(WORKS.flatMap((w) => (w.hi ? [[w.en, w.hi]] : []))) },
  bn: { text: bn as Flat, works: Object.fromEntries(WORKS.flatMap((w) => (w.bn ? [[w.en, w.bn]] : []))) },
}
const file = (f: string) => (fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as Partial<Record<Part, Flat>>) : null)
/** Shown before all their words were here: until the rest is taken in, that part of the museum speaks English to them. A language that lacks nothing leaves this list. */
const EARLY: readonly AltLang[] = ['hi', 'bn']

/** Bengali that was here before the rule for its figures, and stays until a reader goes through it. */
const KEPT: Partial<Record<AltLang, readonly string[]>> = { bn: ['Along the east wall of the court runs a sacred heirloom cloth 4.9 metres long'] }

test('every text a visitor sees has a key', () => assert.deepEqual(loose(process.cwd()), []))

test('no key stands in two parts, and every note belongs to a text', () => {
  const keys = Object.values(PARTS).flatMap((p) => Object.keys(p))
  assert.equal(new Set(keys).size, keys.length)
  assert.deepEqual(keys.filter((k) => k in en), [])
  assert.deepEqual(Object.keys(NOTES).filter((k) => !(k in more) && !(k in en) && !(k in TODAY.works)), [])
})

test('the list has English and the twenty-two languages of the Eighth Schedule, and the visitor meets only those that are shown', () => {
  assert.equal(LANGUAGES.length, 23)
  assert.equal(OTHERS.length, 22)
  assert.equal(new Set(LANGUAGES.map((l) => l.id)).size, 23)
  assert.deepEqual(LANGS.map((l) => l.id), LANGUAGES.filter((l) => l.shown).map((l) => l.id))
  for (const l of LANGUAGES) {
    assert.ok(isLanguage(l.id))
    assert.equal(isLang(l.id), l.shown, l.id)
    assert.doesNotThrow(() => new Intl.NumberFormat(`en-u-nu-${l.digits}`).format(12), l.id)
  }
  assert.ok(!isLanguage('fr'))
  assert.ok(!isLanguage(null))
})

for (const l of OTHERS as readonly (Language & { id: AltLang })[]) {
  const words = file(`src/museum/i18n/words/${l.id}.json`)
  const made = file(`src/museum/i18n/made-from/${l.id}.json`)
  if (!words && !l.shown) continue
  test(`${l.name}: its two files are there`, () => {
    assert.ok(words, 'words')
    assert.ok(made, 'made-from')
  })
  test(`${l.name}: its words are whole, clean and made from the English of today`, () => {
    const wrong: string[] = []
    const changed: string[] = []
    let lacks = 0
    for (const part of ['text', 'more', 'works'] as const) {
      const has: Flat = { ...FIRST[l.id]?.[part], ...words?.[part] }
      for (const [k, today] of Object.entries(TODAY[part])) {
        const name = `${part} ${k.slice(0, 60)}`
        if (has[k] === undefined) {
          lacks++
          if (l.shown && !EARLY.includes(l.id)) wrong.push(`${name}: missing`)
          continue
        }
        const kept = has[k] === FIRST[l.id]?.[part]?.[k] && KEPT[l.id]?.some((x) => k.startsWith(x))
        if (!kept) for (const f of faults(today, has[k], l)) wrong.push(`${name}: ${f}`)
        if (made?.[part]?.[k] !== today) changed.push(`${part} ${k}`)
      }
      for (const k of Object.keys(has)) if (!(k in TODAY[part])) wrong.push(`${part} ${k.slice(0, 60)}: no longer in the museum`)
    }
    assert.deepEqual(wrong, [], `${l.name}: ${wrong.length} texts`)
    assert.ok(lacks || !EARLY.includes(l.id), `${l.name} lacks nothing: take it off EARLY`)
    assert.deepEqual(changed, [], `${l.name}: the English of these has changed since they were translated`)
  })
}

test('the faults that are looked for are found', () => {
  const te = OTHERS.find((l) => l.id === 'te')!
  const mr = OTHERS.find((l) => l.id === 'mr')!
  const one = (english: string, t: string, l: Language = te) => faults(english, t, l).join('; ')
  assert.equal(one('Enter the pavilion', 'మంటపంలోకి రండి'), '')
  assert.match(one('Enter', ' '), /empty/)
  assert.match(one('Enter the pavilion', 'Enter the pavilion'), /left in English/)
  assert.match(one('Go to {room}', 'వెళ్ళండి'), /placeholders/)
  assert.match(one('Enter the pavilion', 'मंडप में आइए'), /another script/)
  assert.match(one('Room 12 is open', 'खोली 12 उघडी आहे', mr), /figures/)
  assert.match(one('Close', 'మూసివేయండి '.repeat(6).trim()), /too long/)
  assert.match(one('Open the clay door', 'తలుపు clay'), /English words left/)
})
