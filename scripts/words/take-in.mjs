/**
 * Takes translated languages into the museum: node scripts/words/take-in.mjs <language>|all [--show] [--new 649,…] [--from <folder>] [--clay <folder>] [--stone <folder>]
 * Reads <folder>/<language>/part-*.json, { "number": "translation" }, with the English of <folder>/all.json and part-*.txt, and writes src/museum/i18n/words/<language>.json
 * and src/museum/i18n/made-from/<language>.json: the exact English each text was made from, so that a test can name what has to be translated again.
 * Texts that the museum of clay or the one of stone says in the same words are translated once: <folder>/same-as-clay.json and same-as-stone.json name their numbers there, and
 * they are read from the translators' folder of that museum. A translation made for this museum goes before them.
 *   all      all twenty-two at once, and each has to be whole
 *   --show   offers the language to visitors: only when nothing is missing
 *   --new    numbers whose English changed after it was given out and that were translated from the new one
 * Nothing is written, for no language, when one text has a fault, is missing where it has to be there, or has a number the museum does not know.
 * Hindi and Bengali were here first: only their gaps are filled. A text for something they already have is refused, and at the end it is proved that not one word of theirs has changed.
 * The folder is WORDS_FROM, or the one of the translators.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bn } from '../../src/museum/i18n/bn.ts'
import { hi } from '../../src/museum/i18n/hi.ts'
import { LANGUAGES } from '../../src/museum/i18n/languages.ts'
import { faults } from './faults.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), args = process.argv.slice(2), after = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const which = args[0], show = args.includes('--show'), from = after('--from') ?? process.env.WORDS_FROM ?? path.resolve(import.meta.dirname, '../../../kit/cloth'), fresh = new Set((after('--new') ?? '').split(',').filter(Boolean).map(Number))
const others = ['clay', 'stone'].map((name) => ({ name, dir: after(`--${name}`) ?? path.join(from, '..', name), file: `${from}/same-as-${name}.json` })).filter((o) => fs.existsSync(o.file))
const stop = (say) => { console.error(say); process.exit(1) }
const theirs = LANGUAGES.filter((x) => x.id !== 'en'), chosen = which === 'all' ? theirs : theirs.filter((x) => x.id === which)
if (!chosen.length) stop(`which language? all ${theirs.map((x) => x.id).join(' ')}`)
const whole = show || which === 'all'
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), names = (dir, like) => fs.readdirSync(dir).filter((f) => like.test(f)).sort()
const all = json(`${from}/all.json`), by = new Map(all.map((r) => [r.n, r])), at = new Map(all.map((r) => [`${r.group}|${r.key}`, r]))
/** What the translators were given, which may be older than what the museum says today. */
const given = new Map(names(from, /^part-\d+\.txt$/).flatMap((f) => fs.readFileSync(`${from}/${f}`, 'utf8').split('\n').flatMap((s) => (/^\d+\t/.test(s) ? [[+s.split('\t')[0], s.split('\t').at(-1)]] : []))))
for (const o of others) { o.same = json(o.file); o.all = new Map(json(`${o.dir}/all.json`).map((r) => [r.n, r])) }
const FIRST = { hi, bn }, PART = { interface: 'text', home: 'more', pages: 'more' }, partOf = (r) => PART[r.group] ?? 'works', cut = (s, n = 70) => String(s).slice(0, n)

/** The translations in a folder, by number; what cannot be read, or stands twice, is told. */
function parts(dir, tell) {
  const got = new Map()
  if (!fs.existsSync(dir)) return got
  for (const f of names(dir, /^part-\d+\.json$/)) {
    const body = fs.readFileSync(`${dir}/${f}`, 'utf8'); let o
    try { o = JSON.parse(body) } catch (e) { tell(`${f} cannot be read: ${e.message}`); continue }
    const lines = [...body.matchAll(/^\s*\{?\s*"(\d+)"\s*:/gm)].map((m) => m[1]); for (const n of new Set(lines.filter((n, i) => lines.indexOf(n) !== i))) tell(`${n} stands twice in ${f}`)
    for (const [n, t] of Object.entries(o)) { if (got.has(+n)) tell(`${n} stands twice, the second time in ${f}`); got.set(+n, t) }
  }
  return got
}

function gather(l) {
  const bad = [], log = [], own = parts(`${from}/${l.id}`, (s) => bad.push(s)), got = new Map(), first = FIRST[l.id]
  const take = (r, t, where = '') => { got.set(r.n, t); for (const say of faults(r.en, t, l)) bad.push(`${r.n} [${cut(r.key, 40)}]${where} ${say} | ${cut(r.en)} | ${cut(t)}`) }
  if (!own.size) bad.push(`nothing in ${from}/${l.id}`)
  for (const [n, t] of own) {
    const r = by.get(n)
    if (!r) bad.push(`${n} is no number of this museum`)
    else if (r[l.id]) bad.push(`${n} [${cut(r.key, 40)}] ${l.name} already has this and keeps it: ${cut(r[l.id])}`)
    else take(r, t)
  }
  // the list the translators had has to say the same of the first two languages as the museum itself
  if (first) {
    for (const r of all) if (r.group === 'interface' && (first[r.key] ?? null) !== r[l.id]) bad.push(`${r.n} [${r.key}] all.json is older than ${l.id}.ts: make it again`)
    for (const k of Object.keys(first)) if (!at.has(`interface|${k}`)) bad.push(`[${k}] of ${l.id}.ts is not in all.json: make it again`)
  }
  // what two museums say in the same words
  for (const { name, dir, same, all: there } of others) {
    const said = parts(`${dir}/${l.id}`, (s) => bad.push(`${name}: ${s}`))
    for (const { key, group, [name]: n } of same) {
      const r = at.get(`${group}|${key}`), t = said.get(n) ?? there.get(n)?.[l.id]
      if (!r || got.has(r.n) || r[l.id] || !t) continue
      if (there.get(n)?.en !== r.en) { log.push(`${r.n} [${cut(key, 40)}] is no longer the same as ${n} in ${name}, left out`); continue }
      take(r, t, ` from ${n} of ${name}:`)
    }
  }
  const lacks = all.filter((r) => !got.has(r.n) && !r[l.id]), old = all.filter((r) => got.has(r.n) && given.has(r.n) && given.get(r.n) !== r.en && !fresh.has(r.n))
  if (whole) for (const r of lacks) bad.push(`${r.n} [${cut(r.key, 40)}] is missing | ${cut(r.en)}`)
  for (const r of old) bad.push(`${r.n} its English changed after it was given out. If the translation follows the new one, add it to --new; if not, translate again | ${r.en} | ${got.get(r.n)}`)
  const words = { text: {}, more: {}, works: {} }, made = { text: {}, more: {}, works: {} }
  for (const r of all) {
    const t = got.get(r.n)
    if (t === undefined && !r[l.id]) continue
    made[partOf(r)][r.key] = t !== undefined && fresh.has(r.n) ? r.en : given.get(r.n) ?? r.en
    if (t !== undefined) words[partOf(r)][r.key] = t
  }
  return { l, bad, log, got, lacks, words, made }
}

const told = chosen.map(gather), wrong = told.filter((x) => x.bad.length)
for (const x of told) for (const s of x.log) console.log(`${x.l.name}: ${s}`)
if (wrong.length) stop(`${wrong.reduce((a, x) => a + x.bad.length, 0)} faults, nothing written\n${wrong.map((x) => `${x.l.name} (${x.l.id}): ${x.bad.length}\n  ${x.bad.join('\n  ')}`).join('\n')}`)

const I18N = 'src/museum/i18n', put = (f, body) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), body) }
for (const { l, got, lacks, words, made } of told) {
  put(`${I18N}/words/${l.id}.json`, JSON.stringify(words, null, 1) + '\n'); put(`${I18N}/made-from/${l.id}.json`, JSON.stringify(made, null, 1) + '\n')
  console.log(`${l.name}: ${got.size} texts taken in, ${lacks.length} missing`)
}
const list = path.join(root, I18N, 'languages.ts')
for (const { l, lacks } of told) if (!l.shown) {
  if (!show) { console.log(`${l.name}: ${lacks.length ? 'not shown to visitors' : 'complete, not shown yet: add --show'}`); continue }
  const was = fs.readFileSync(list, 'utf8'), now = was.replace(new RegExp(`(\\{ id: '${l.id}',.*shown: )false`), '$1true')
  if (now === was) stop(`${l.name}: its line in languages.ts was not found`)
  fs.writeFileSync(list, now); console.log(`${l.name}: shown to visitors from now on`)
}
// a language that lacks nothing is held to the rule for all: it leaves the list of those that were shown early
const test = path.join(root, 'tests/unit/cloth-words.test.ts'), early = /(const EARLY: readonly AltLang\[\] = )\[([^\]]*)\]/
for (const { l, lacks } of told) if (FIRST[l.id] && !lacks.length) { const was = fs.readFileSync(test, 'utf8'); fs.writeFileSync(test, was.replace(early, (_, head, ids) => `${head}[${ids.split(',').map((s) => s.trim()).filter((s) => s && s !== `'${l.id}'`).join(', ')}]`)) }

// the proof for the two that were here first, read back from the disk
for (const { l } of told.filter((x) => FIRST[x.l.id])) {
  const file = json(path.join(root, I18N, `words/${l.id}.json`)), had = all.filter((r) => r[l.id]), covered = had.filter((r) => file[partOf(r)][r.key] !== undefined)
  if (covered.length) stop(`${l.name}: ${covered.length} words that were here are covered by new ones: ${covered.map((r) => r.n).join(' ')}`)
  try { execFileSync('git', ['-C', root, 'diff', '--quiet', 'HEAD', '--', `${I18N}/${l.id}.ts`, `${I18N}/tourText.ts`, 'src/museum/config'], { stdio: 'inherit' }) } catch { stop(`${l.name}: a file with words that were here differs from the last commit (${I18N}/${l.id}.ts, tourText.ts or src/museum/config), or git cannot tell`) }
  console.log(`${l.name}: ${had.length} texts were here before, not one is changed or covered`)
}
