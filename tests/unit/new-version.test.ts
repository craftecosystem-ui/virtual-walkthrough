/** A new version of the museum (src/museum/pwa): when an open page counts as old, and that a new worker keeps the files of the last one. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { sameRelease } from '../../src/museum/pwa/version'

const page = (...names: string[]) => `<html><head>${names.map((n) => `<script src="/_next/static/immutable/chunks/${n}.js" async=""></script>`).join('')}</head><body><script>self.x=1</script></body></html>`
const at = (...names: string[]) => names.map((n) => `https://museum.example/_next/static/immutable/chunks/${n}.js`)

test('a page is new when it has every script the site sends now, also with more loaded since', () => {
  assert.equal(sameRelease(page('a', 'b'), [...at('b', 'a', 'later'), '']), true)
  assert.equal(sameRelease(page('a', 'b').replaceAll('.js"', '.js?dpl=1"'), at('a', 'b')), true)
})
test('one other script makes it an old page', () => assert.equal(sameRelease(page('a', 'c'), at('a', 'b')), false))
test('an answer that is no page of the site says nothing', () => assert.equal(sameRelease('<html>sign in</html>', at('a')), true))

test('the new worker keeps the files of the one before it', () => {
  // another VERSION throws every stored file away: then a returning visitor fetches the whole museum again. Change it only for that.
  assert.match(fs.readFileSync('public/sw.js', 'utf8'), /const VERSION = 'v2'/)
})
