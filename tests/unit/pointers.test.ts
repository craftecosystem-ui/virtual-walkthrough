/** The museum's own pointers: every picture the stylesheet names is there, in the size it is shown in, with its clicking point inside. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

test('each pointer is there at 32 points and at 64 for fine screens', () => {
  const css = fs.readFileSync('src/museum/ui/pointers.css', 'utf8'), named = [...new Set([...css.matchAll(/url\('(\/brand\/pointers\/[^']+)'\)/g)].map((m) => m[1]))]
  assert.equal(named.length, 10)
  for (const f of named) { const b = fs.readFileSync(`public${f}`), side = f.includes('@2x') ? 64 : 32; assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [side, side], f) }
  for (const s of ['rest', 'walk', 'open', 'act']) assert.match(css, new RegExp(`--sign-${s}: image-set\\(.*2x\\) 2 2, `), s)
})
test('the system pointer stays where the visitor or the system asks for it', () => {
  const css = fs.readFileSync('src/museum/ui/pointers.css', 'utf8'); assert.doesNotMatch(css.replaceAll('html:not(.own-pointer)', ''), /(?<!\()html[ .{]/); assert.match(css, /forced-colors: active/); assert.match(css, /pointer: fine/)
})
