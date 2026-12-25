import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LANGS, loadWords } from '../../src/museum/i18n/core'
import { lettered, placeNames, type Box, type Ground, type Name, type Solid } from '../../src/museum/ui/placeNames'
import { planGround, roomNames } from '../../src/museum/ui/planRooms'

const block = (x0: number, y0: number, x1: number, y1: number): Solid => ({
  box: { x0, y0, x1, y1 },
  near: (x, y, by) => x >= x0 - by && x <= x1 + by && y >= y0 - by && y <= y1 + by,
})
const house = (w: number, h: number, things: Solid[] = []): Ground => {
  const [x0, y0, x1, y1] = [20 - w / 2, 20 - h / 2, 20 + w / 2, 20 + h / 2]
  return {
    bounds: { x0: 0, y0: 0, x1: 40, y1: 40 },
    cell: 0.1,
    rooms: [{ id: 'hall', box: { x0, y0, x1, y1 }, has: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 }],
    walls: [block(x0 - 0.3, y0 - 0.3, x0, y1 + 0.3), block(x1, y0 - 0.3, x1 + 0.3, y1 + 0.3), block(x0, y0 - 0.3, x1, y0), block(x0, y1, x1, y1 + 0.3)],
    things,
    taken: [],
  }
}
const half = (line: string) => line.length * 0.5
const put = (ground: Ground, text: string, at: [number, number] = [20, 20]) => placeNames(ground, [{ room: 'hall', text, size: 1, at }], half)[0]
const apart = (a: Box, b: Box) => a.x0 >= b.x1 || a.x1 <= b.x0 || a.y0 >= b.y1 || a.y1 <= b.y0

test('a name that has room stays where it is', () => {
  const p = put(house(8, 4), 'Library')
  assert.deepEqual([p.lines, p.size, p.x, p.y, p.lead, p.touches], [['Library'], 1, 20, 20, undefined, false])
})

test('a name of two words takes two lines where one is too wide', () => {
  const p = put(house(5.2, 5), 'Reading hall')
  assert.deepEqual([p.lines, p.size, p.lead], [['Reading', 'hall'], 1, undefined])
})

test('a name moves within its room to where it is clear of the wall', () => {
  const p = put(house(8, 5), 'Library', [17, 20])
  assert.deepEqual([p.lines, p.size, p.lead], [['Library'], 1, undefined])
  assert.ok(p.x > 17 && p.boxes[0].x0 >= 16)
})

test('a name with no room inside stands outside with a line into its room', () => {
  const g = house(2.4, 9)
  const p = put(g, 'Parikrama')
  assert.equal(p.touches, false)
  assert.equal(p.size, 1)
  assert.ok(p.lead && g.rooms[0].has(p.lead[2], p.lead[3]))
  for (const b of p.boxes) for (const w of [...g.walls.map((x) => x.box), g.rooms[0].box]) assert.ok(apart(b, w))
})

test('a name steps off a piece of furniture where that costs little', () => {
  const table = block(18, 19.5, 22, 20.5)
  const p = put(house(9, 8, [table]), 'Library')
  assert.ok(p.boxes.every((b) => apart(b, table.box)))
})

const WIDE = /[\p{Script=Malayalam}\p{Script=Tamil}\p{Script=Kannada}\p{Script=Telugu}\p{Script=Oriya}]/u
const estimate = (line: string) => {
  let w = 0
  for (const c of line) {
    if (/[\p{Mn}\p{Cf}]/u.test(c)) continue
    if (/\p{Mc}/u.test(c)) w += 0.5
    else if (c === ' ') w += 0.3
    else if (WIDE.test(c)) w += 1.2
    else if (/[\p{Script=Latin}\p{P}]/u.test(c)) w += 0.55
    else if (/\p{Script=Arabic}/u.test(c)) w += 0.65
    else w += 0.8
  }
  return w
}

for (const letters of [1, 0.7, 1.6]) test(`on the plan no name of a room touches a wall, in any language, with letters of ${letters}`, async (t) => {
  const ground = planGround()
  const wrong: string[] = []
  const outside: string[] = []
  const small: string[] = []
  assert.ok(LANGS.length >= 23)
  for (const { id: lang } of LANGS) {
    await loadWords(lang)
    const names: Name[] = lettered(roomNames(lang), letters)
    const places = placeNames(ground, names, estimate)
    if (letters > 1) assert.ok(places.filter((p, n) => p.size > names[n].size / letters).length > places.length / 2, `${lang}: most names are larger`)
    assert.equal(places.length, ground.rooms.length)
    places.forEach((p, n) => {
      const told = `${lang} ${p.room} "${p.lines.join(' / ')}"`
      if (p.lead) outside.push(told)
      if (p.size < names[n].size * 0.75 - 1e-6) small.push(`${told} at ${Math.round((100 * p.size) / names[n].size)} %`)
      let hit = p.touches
      for (const b of p.boxes)
        for (const w of ground.walls) {
          if (apart(b, w.box)) continue
          for (let y = b.y0; y <= b.y1; y += 0.15) for (let x = b.x0; x <= b.x1; x += 0.15) hit ||= w.near(x, y, 0)
        }
      for (const q of places) if (q !== p && q.boxes.some((a) => p.boxes.some((b) => !apart(a, b)))) hit = true
      if (p.lead && !ground.rooms.find((r) => r.id === p.room)!.has(p.lead[2], p.lead[3])) hit = true
      if (hit) wrong.push(told)
    })
  }
  t.diagnostic(`outside with a line: ${outside.join(', ') || 'none'}`)
  t.diagnostic(`smaller than three quarters: ${small.join(', ') || 'none'}`)
  assert.deepEqual(wrong, [])
})
