import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Turns, type List } from '../../src/museum/utils/turns'

const wait = () => new Promise((r) => setTimeout(r, 5))
/** A list whose pieces write their names down when they are set up; a piece may hold a list. */
function make(turns: Turns, said: string[], names: (string | [string, string[]])[], cost: () => void = () => {}): List {
  let had = 0
  const list: List = {
    total: names.length,
    show(n) {
      queueMicrotask(() => {
        for (const p of names.slice(had, n)) {
          cost()
          if (typeof p === 'string') said.push(p)
          else {
            said.push(p[0])
            turns.join(make(turns, said, p[1], cost))
          }
        }
        had = n
        turns.stands(list)
      })
    },
  }
  return list
}

test('all pieces stand in the order of the scene, a list within a piece before what follows it', async () => {
  const turns = new Turns()
  assert.equal(turns.done, false, 'nothing has begun')
  const said: string[] = []
  let t = 0
  const slow = new Turns(() => (t += 50))
  slow.join(make(slow, said, ['lights', ['walls', ['north', 'south']], ['none', []], 'works']))
  assert.equal(slow.done, false)
  for (let k = 0; k < 20 && !slow.done; k++) await wait()
  assert.deepEqual(said, ['lights', 'walls', 'north', 'south', 'none', 'works'])
  assert.equal(slow.done, true)
})

test('a costly piece comes alone, quick ones several at a time', async () => {
  let t = 0
  let cost = 0
  const turns = new Turns(() => t)
  const steps: number[] = []
  const names = Array.from({ length: 40 }, (_, k) => `${k}`)
  const list = Object.assign(make(turns, [], names, () => (t += cost)), { light: true })
  const show = list.show
  list.show = (n) => (steps.push(n), show(n))
  turns.join(list)
  // from the third time on
  const quick = list.show
  list.show = (n) => {
    if (steps.length === 2) cost = 100
    quick(n)
  }
  while (!turns.done) await wait()
  assert.deepEqual(steps.slice(0, 3), [1, 3, 7])
  const last = steps.slice(-5)
  assert.ok(last.every((n, k) => !k || n - last[k - 1] === 1), String(steps))
})

test('pieces that are not said to be light come one at a time, however quick', async () => {
  const turns = new Turns(() => 1)
  const steps: number[] = []
  const list = make(turns, [], ['a', 'b', 'c', 'd'])
  const show = list.show
  list.show = (n) => (steps.push(n), show(n))
  turns.join(list)
  while (!turns.done) await wait()
  assert.deepEqual(steps, [1, 2, 3, 4])
})

test('a list that is taken away holds nobody up', async () => {
  const turns = new Turns()
  const leave = turns.join({ total: 3, show: () => {} })
  await wait()
  assert.equal(turns.done, false)
  leave()
  await wait()
  assert.equal(turns.done, true)
})

test('a list that is taken away and joins again goes on where it was', async () => {
  const turns = new Turns(() => 1)
  const steps: number[] = []
  let state = 0
  // as React does: told the number it has already, it says nothing
  const list: List = {
    total: 3,
    show: (n) => {
      steps.push(n)
      if (n !== state) queueMicrotask(() => turns.stands(list))
      state = n
    },
  }
  let leave = turns.join(list)
  while (steps.length < 1) await wait()
  leave()
  leave = turns.join(list)
  for (let k = 0; k < 20 && !turns.done; k++) await wait()
  assert.deepEqual(steps, [1, 2, 3])
  assert.equal(turns.done, true)
  leave()
  turns.join(list)
  await wait()
  assert.deepEqual(steps, [1, 2, 3], 'one that was whole stays whole')
  assert.equal(turns.done, true)
})
