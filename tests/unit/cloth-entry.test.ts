/** The entry page on a phone: the room kept free under the text holds the language button, whatever order the stylesheets come in. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (f: string) => readFileSync(`src/museum/ui/${f}`, 'utf8').replace(/\/\*[^]*?\*\//g, '')
const entry = read('entry.css')

/** The last value a phone 360 px wide and `h` tall gets for a property of exactly this selector in entry.css. */
function onPhone(h: number, selector: string, property: string) {
  let value = NaN
  const blocks = [...entry.matchAll(/@media ([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)]
  for (const [, query, body] of blocks) {
    const holds = [...query.matchAll(/\((max|min)-(width|height): (\d+)px\)/g)]
    if (!holds.length || !holds.every(([, end, side, px]) => (end === 'max' ? (side === 'width' ? 360 : h) <= +px : (side === 'width' ? 360 : h) >= +px))) continue
    for (const [, sel, rules] of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const m = sel.trim() === selector && rules.match(new RegExp(`(?:^|[;\\s])${property}: calc\\((\\d+)px`))
      if (m) value = +m[1]
    }
  }
  return value
}

test('the text of the entry page ends above the language button on every phone', () => {
  for (const h of [560, 568, 640, 664, 700, 701, 760, 844, 860, 861, 915]) {
    const free = onPhone(h, '.ui-entry', 'padding-bottom')
    const button = onPhone(h, '.ui-entry .ui-entry__lang.ui-langpick', 'bottom') + 40
    assert.ok(free >= button + 12, `360 x ${h}: ${free} px free, the button reaches up to ${button}`)
  }
})

test('only entry.css sets the paddings of the entry page', () => {
  for (const f of ['tongues.css', 'rtl.css']) assert.doesNotMatch(read(f), /\.ui-entry\s*\{/, f)
})
