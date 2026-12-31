/** Which files come first, and what "Enter without waiting" waits for (utils/order.ts). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { MUSEUM } from '../../src/museum/config/museum'
import { goesIn, preparation } from '../../src/museum/effects/preparation'
import { filesOfRooms, missingIn, nearIsHere, rank, tally } from '../../src/museum/utils/order'
import { Store } from '../../src/museum/utils/store'
import { underway } from '../../src/museum/utils/underway'

const copy = (u: string) => u.replace(/\.(jpe?g|png)$/, '.1024.webp')
const address = (f: { url: string; kind: string }) => (f.kind === 'work' ? copy(f.url) : f.url)
const files = filesOfRooms(copy)
const start = MUSEUM.visitor.start

test('the files of the rooms are known, and what is seen from the first place is asked for first', () => {
  assert.ok(files.length > 60, String(files.length))
  for (const f of files) assert.ok(fs.existsSync(`public${address(f)}`), address(f))
  const ranks = files.map((f) => rank(address(f)))
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b))
  const near = ranks.filter((r) => r === 0).length
  assert.ok(near > 10 && near < files.length / 2, `${near} of ${files.length}`)
  assert.deepEqual(tally(false), { here: 0, of: files.length })
  assert.deepEqual(tally(true), { here: 0, of: near })
  assert.equal(rank('/brand/unknown.svg'), 0, 'what nobody knows is waited for')
})
test('who goes in without waiting waits for what is seen from there, and for nothing else', () => {
  const over = new Map(files.map((f) => [address(f), underway.begin(address(f))]))
  assert.equal(nearIsHere(), false)
  const near = files.map(address).filter((u) => rank(u) === 0)
  for (const u of near.slice(1)) over.get(u)!()
  assert.equal(nearIsHere(), false, 'one is missing')
  over.get(near[0])!()
  assert.equal(nearIsHere(), true, 'the farther rooms still come')
  assert.deepEqual(tally(true), { here: near.length, of: near.length })
  assert.equal(tally(false).here, near.length)
  for (const f of over.values()) f()
  assert.equal(underway.now.size, 0)
})
test('the room the visitor walks to comes next', async () => {
  const s = new Store('https://store.example.org/x', undefined, undefined, [1, 1])
  const at = { x: start.x as number, z: start.z as number }
  s.rank = (u) => rank(u, at.x, at.z)
  const done = await s.place()
  const got: string[] = []
  const far = files.map(address).filter((u) => rank(u) > 0)
  const wanted = far.at(-1)!
  for (const u of far) void s.place(u).then((back) => (got.push(u), setImmediate(back)))
  // he stands in that file's own room by now
  search: for (at.x = -40; at.x < 40; at.x++) for (at.z = -45; at.z < 25; at.z++) if (!rank(wanted, at.x, at.z)) break search
  assert.equal(rank(wanted, at.x, at.z), 0)
  done()
  while (got.length < far.length) await new Promise((ok) => setImmediate(ok))
  const ranks = got.map((u) => rank(u, at.x, at.z))
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b))
  assert.equal(ranks[0], 0)
})
test('one press of "Enter without waiting" is enough; who did not press is asked', () => {
  assert.equal(goesIn('ready'), false)
  preparation.early = true
  assert.equal(goesIn('loading'), false, 'the first place does not stand yet')
  assert.equal(goesIn('ready'), true)
  assert.equal(goesIn('entered'), false)
  preparation.early = false
})
test('what is still missing in the room one stands in is counted, and in no other', () => {
  const piece = files.map(address).find((u) => u.startsWith('/models/team/'))!
  // tests above fetched them all once; here nothing is fetched yet
  underway.done.clear()
  assert.equal(missingIn('gallery-d'), 0)
  const over = underway.begin(piece)
  assert.equal(missingIn('gallery-d'), 1)
  assert.equal(missingIn('theatre'), 0)
  assert.equal(missingIn(''), 0)
  over()
  const again = underway.begin(piece)
  assert.equal(missingIn('gallery-d'), 0, 'fetched a second time, it is here already')
  again()
})
