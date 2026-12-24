/** The letters of the twenty-two languages: on the page (fonts.css), on a canvas (paint.ts) and as files; and the menu that lists them all. */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LANGUAGES, OTHERS } from '../../src/museum/i18n/languages'
import { OWN, lined } from '../../src/museum/i18n/paint'
import { stepTo } from '../../src/museum/ui/stepTo'
import { tongueAt, turns } from '../../src/museum/xr/vrCard'

const css = readFileSync('src/museum/i18n/fonts.css', 'utf8')
const faces = [...css.matchAll(/@font-face \{ font-family: '([^']+)'; src: url\('\.\/([^']+)'\).*?unicode-range: ([^;]+);/g)].map(([, family, file, range]) => ({
  family,
  file,
  has: (c: number) => range.split(', ').some((r) => {
    const [a, b = a] = r.slice(2).split('-').map((x) => parseInt(x, 16))
    return c >= a && c <= b
  }),
}))

test('every language has its two faces, the same on the page and on a canvas', () => {
  for (const l of OTHERS) {
    const rule = css.split('\n').find((r) => r.startsWith('[lang]:') && r.includes(`:lang(${l.id})`) && r.includes('--own-cut'))
    assert.ok(rule, `${l.name}: no rule in fonts.css`)
    assert.deepEqual([/--own-cut: '([^']+)'/.exec(rule)![1], /--own-read: '([^']+)'/.exec(rule)![1]], [...OWN[l.id]], l.name)
    for (const family of OWN[l.id]) {
      const own = faces.filter((f) => f.family === family)
      assert.ok(own.length, `${family}: no @font-face`)
      for (const c of l.native) if (c.codePointAt(0)! > 0x2fff || (c.codePointAt(0)! > 0x5ff && c.codePointAt(0)! < 0x2000)) assert.ok(own.some((f) => f.has(c.codePointAt(0)!)), `${family} has no ${c}`)
    }
  }
})

test('the files are here, with their licence', () => {
  for (const f of faces) assert.ok(existsSync(`src/museum/i18n/${f.file}`), f.file)
  assert.ok(existsSync('src/museum/i18n/fonts/OFL.txt'))
})

test('the menu has the letters of every name', () => {
  const names = faces.filter((f) => f.family === 'Cloth Names')
  for (const l of OTHERS) for (const c of l.native) if (c.codePointAt(0)! > 0x5ff && c.codePointAt(0)! !== 0x2019) assert.ok(names.some((f) => f.has(c.codePointAt(0)!)), `${l.name}: ${c}`)
})

test('arrows and letters lead through all twenty-three names', () => {
  const names = LANGUAGES.map((l) => l.name)
  assert.equal(names.length, 23)
  assert.equal(stepTo('ArrowDown', 0, 2, names), 2)
  assert.equal(stepTo('ArrowRight', 22, 2, names), 0)
  assert.equal(stepTo('ArrowDown', 22, 2, names), 22)
  assert.equal(names[stepTo('m', 0, 2, names)!], 'Maithili')
  assert.equal(stepTo('End', 3, 2, names), 22)
  assert.equal(stepTo('Tab', 3, 2, names), null)
})

test('in the headset every name of the list can be pointed at', () => {
  const n = 23, rows = Math.ceil(n / 2), seen = new Set<number>()
  for (let v = 0; v < 1; v += 0.01) for (const u of [0.25, 0.75]) {
    const i = tongueAt(u, v, n)
    if (i !== null) seen.add(i)
  }
  assert.equal(seen.size, n)
  assert.equal(tongueAt(0.25, 0.94, n), 0)
  assert.equal(tongueAt(0.75, 0.05, n), null)
  assert.ok(rows === 12)
  assert.ok(turns(0.9, 0.03, false) && !turns(0.1, 0.03, false) && turns(0.1, 0.03, true) && !turns(0.9, 0.5, false))
})

test('English inside a line from right to left keeps its order', () => {
  assert.equal(lined('Bagru print.', 'ur'), '\u2068Bagru print.\u2069')
  assert.equal(lined('مٹی', 'ur'), 'مٹی')
  assert.equal(lined('Bagru print.', 'hi'), 'Bagru print.')
})

/** Every rule of the visitor's stylesheets that says in which letters something is set: file, selector, family. */
const families = ['src', 'app'].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.css') && !/(^|[\\/])admin[\\/]/.test(f))
    .flatMap((f) =>
      [...readFileSync(`${dir}/${f}`, 'utf8').replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) =>
        [...body.matchAll(/(?:^|[;\s])font(?:-family)?:\s*([^;]+)/g)].map((m) => ({ file: f, selector: selector.trim(), family: m[1] })),
      ),
    ),
)

test('the names of the languages need one small file, in whatever language the page is', () => {
  // `--font-ui` and `--font-display` bring the letters of the language an element is marked with: over a list of all names they would fetch every script there is
  const own = /\.(?:ui-tongues__own|ui-native|ui-langpick__btn|lp-tongue__now)(?![\w-])(?! (?:svg|small))|\.guide-langs a/
  const rules = families.filter((r) => r.selector.split(/,(?![^(]*\))/).some((s) => own.test(s)))
  for (const name of ['ui-tongues__own', 'ui-native', 'ui-langpick__btn', 'lp-tongue__now', 'guide-langs']) assert.ok(rules.some((r) => r.selector.includes(name)), `no rule sets the letters of ${name}`)
  for (const r of rules) {
    assert.match(r.family, /Inter'?, 'Cloth Names', /, `${r.file}: ${r.selector}`)
    assert.doesNotMatch(r.family, /--font-(?:ui|display)|--own-/, `${r.file}: ${r.selector}`)
  }
})
