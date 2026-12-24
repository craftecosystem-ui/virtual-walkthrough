/** What must not be wrong with a translated text, whoever wrote it. Used when words are taken in (take-in.mjs) and by tests/unit/cloth-words.test.ts. */
const BLOCK = { Beng: /[\u0980-\u09FF]/u, Deva: /[\u0900-\u097F\u1CD0-\u1CFF\uA8E0-\uA8FF]/u, Gujr: /[\u0A80-\u0AFF]/u, Knda: /[\u0C80-\u0CFF]/u, Arab: /[\u0600-\u06FF\u0750-\u077F\u0870-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u, Mlym: /[\u0D00-\u0D7F]/u, Mtei: /[\uABC0-\uABFF\uAAE0-\uAAFF]/u, Orya: /[\u0B00-\u0B7F]/u, Guru: /[\u0A00-\u0A7F]/u, Olck: /[\u1C50-\u1C7F]/u, Taml: /[\u0B80-\u0BFF]/u, Telu: /[\u0C00-\u0C7F]/u }
const ZERO = { latn: 0x30, beng: 0x9e6, deva: 0x966, mtei: 0xabf0, olck: 0x1c50 }, SETS = [0x30, 0x9e6, 0x966, 0xae6, 0xce6, 0x660, 0x6f0, 0xd66, 0xabf0, 0xb66, 0xa66, 0x1c50, 0xbe6, 0xc66]
const setOf = (c) => { const p = c.codePointAt(0); return SETS.find((z) => p >= z && p < z + 10) }
/** `{n}` and the names of keys, `[F]`. */
const MARK = /\{\w+\}|\[[A-Z]\w*\]/g
const marks = (s) => (s.match(MARK) ?? []).sort().join(' ')
/** Ordinary words of English: small letters, so names, makers and licences may stay as they are. */
const ordinary = (s) => new Set(s.replace(MARK, ' ').replace(/[\w-]+\.\w+|\w+-\w+/g, ' ').match(/(?<![\p{L}’])\p{Ll}{4,}(?!\p{L})/gu) ?? [])
/** Names, the title of a work in its own language, craft words, the browser's own name for a setting, and a stone that is searched for in English. */
const SAME = new Set(['parchin', 'kari', 'pachchikari', 'commesso', 'kundan', 'meshoptimizer', 'three', 'elevenlabs', 'hardware', 'acceleration', 'schist', 'cachgill', 'forme', 'sortant', 'matière'])
/** What a museum has written on a piece, and the key 0: never in other figures. */
const NUMBER = /\b[A-Z]{1,4}\.?\d[\d.]*\d[a-z]?\b|\b70\.49\b|\(0\)/g
/** Texts that may stay without a letter of the language: a unit, a name, an abbreviation. */
const BARE = /^(\{n\} [a-z]{1,2}|[A-Z]{1,3}|DC Handicrafts.*|Email|OK|QR.*)$/
const seg = new Intl.Segmenter('en', { granularity: 'grapheme' })
export const long = (s) => [...seg.segment(s)].length
/** The faults of one text, in words. `l` is the language's line in languages.ts. */
export function faults(en, t, l) {
  if (typeof t !== 'string' || !t.trim()) return ['empty']
  const out = [], bare = t.replace(MARK, ' ')
  if (t !== t.trim() || (/ {2}/.test(t) && !/ {2}/.test(en))) out.push('a space too many')
  if (marks(t) !== marks(en)) out.push(`placeholders ${marks(en) || 'none'} became ${marks(t) || 'none'}`)
  let own = 0; const alien = new Set(), latin = bare.match(/\p{Script=Latin}+/gu) ?? []
  for (const c of bare) if (/[\p{L}\p{M}]/u.test(c)) { if (BLOCK[l.script].test(c)) own++; else if (!/\p{Script=Latin}|\p{Script=Inherited}/u.test(c)) alien.add(c) }
  if (alien.size) out.push(`letters of another script: ${[...alien].slice(0, 8).join(' ')}`)
  const words = ordinary(en), left = [...new Set(latin.filter((w) => words.has(w) && !SAME.has(w)))]
  if (t === en && words.size && !BARE.test(en)) out.push('left in English')
  else if (left.length) out.push(`English words left: ${left.slice(0, 6).join(' ')}`)
  else if (!own && /\p{L}{3,}/u.test(en.replace(MARK, ' ')) && !BARE.test(en)) out.push(`no letter of its own script`)
  const wrong = [...t.replace(NUMBER, ' ').replace(/\b[A-Za-z]+ \d+\b|\b[A-Za-z]*\d+[A-Za-z]+\b|\{\w+\}|CC[ -]?(BY|0)[^ ]*( \d\.\d)?/g, ' ')].filter((c) => { const z = setOf(c); return z !== undefined && z !== ZERO[l.digits] })
  if (wrong.length) out.push(`figures must be ${l.digits}: ${wrong.join('')}`)
  // a button or a heading has only so much room; sentences wrap
  if (long(en) <= 44 && long(t) > long(en) * 2.6 + 14) out.push(`too long for its place: ${long(t)} signs for ${long(en)}`)
  return out
}
