/** The opening screen's door (utils/patience.ts): shut while anything comes, open when all is ready or nothing comes any more. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Patience } from '../../src/museum/utils/patience'

const BEAT = 250
const LIMIT = 40_000

test('slow but moving stays shut, for minutes', () => {
  const p = new Patience(LIMIT)
  // something comes every 39 seconds
  for (let t = 0; t < 600_000; t += BEAT) assert.equal(p.over(false, Math.floor(t / 39_000), BEAT), false, `after ${t / 1000} s`)
})
test('silent for forty seconds opens, not sooner', () => {
  const p = new Patience(LIMIT)
  p.over(false, 7, BEAT)
  for (let t = BEAT; t < LIMIT; t += BEAT) assert.equal(p.over(false, 7, BEAT), false)
  assert.equal(p.over(false, 7, BEAT), true)
})
test('ready opens at once', () => {
  assert.equal(new Patience(LIMIT).over(true, 0, BEAT), true)
})
test('a page that stood still for a minute has not been silent for a minute', () => {
  const p = new Patience(LIMIT)
  p.over(false, 1, BEAT)
  assert.equal(p.over(false, 1, 60_000), false)
})
