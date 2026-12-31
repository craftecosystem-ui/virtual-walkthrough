/** Nobody is let into the sight of a room whose works still come, unless they choose to (navigation/whole.ts). */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { ZONES, zoneAt, type ZoneId } from '../../src/museum/config/layout'
import { arriving, goInNow, held, hold, holds, letGo, look, whenWhole } from '../../src/museum/navigation/whole'
import { seenFrom } from '../../src/museum/navigation/sight'
import { resetVisitor, visitor } from '../../src/museum/state/visitor'
import { filesOfRooms, rank, wanted } from '../../src/museum/utils/order'
import { underway } from '../../src/museum/utils/underway'

const files = filesOfRooms((u) => u)
const spawn = (id: ZoneId) => ZONES.find((z) => z.id === id)!.spawn
const piece = files.find((f) => f.url.startsWith('/models/team/'))!.url
const D = spawn('gallery-d')
const calm = () => { for (let k = 0; k < 3; k++) look() }

beforeEach(() => {
  underway.now.clear()
  underway.done.clear()
  letGo()
  calm()
  resetVisitor()
})

test('nothing is held where nothing is missing', () => {
  let went = 0
  assert.equal(whenWhole(D, () => went++), true)
  assert.equal(went, 1)
  assert.equal(held.room, null)
})
test('a jump into a room that is not whole waits, its files come next, and it is made once the room stands', () => {
  const over = underway.begin(piece)
  look()
  let went = 0
  assert.ok(rank(piece) > 0)
  assert.equal(whenWhole(D, () => went++), false)
  assert.equal(held.room, 'gallery-d')
  assert.equal(rank(piece, wanted.at!.x, wanted.at!.z), 0)
  look()
  over()
  look()
  const stands = arriving(D)
  calm()
  assert.equal(went, 0, 'the piece is here, but not to be seen yet')
  stands()
  calm()
  assert.equal(went, 1)
  assert.equal(held.room, null)
  assert.equal(wanted.at, null)
})
test('on foot no place is reached from which a room is seen that is not whole', () => {
  underway.begin(piece)
  look()
  let kept = 0
  for (let x = -30; x < 30; x++) for (let z = -45; z < 21; z++) {
    const p = { x: x + 0.5, z: z + 0.5 }
    if (!zoneAt(p.x, p.z)) continue
    const sees = !!seenFrom(p.x, p.z)?.has('gallery-d')
    if (sees) kept++
    if (seenFrom(p.x, p.z)) assert.equal(holds(p), sees ? 'gallery-d' : null, JSON.stringify(p))
  }
  assert.ok(kept > 10)
  hold('gallery-d', D)
  look()
  assert.equal(held.room, 'gallery-d')
  visitor.z -= 3
  look()
  assert.equal(held.room, null, 'who walks away no longer waits')
})
test('what is missing where the visitor stands already keeps nobody from walking on', () => {
  underway.begin(piece)
  look()
  Object.assign(visitor, { x: D.x, z: D.z })
  assert.equal(holds({ x: D.x - 1, z: D.z }), null)
})
test('who chooses to goes in at once', () => {
  underway.begin(piece)
  look()
  let went = 0
  whenWhole(D, () => went++)
  goInNow()
  assert.equal(went, 1)
  assert.equal(holds(D), null)
})
