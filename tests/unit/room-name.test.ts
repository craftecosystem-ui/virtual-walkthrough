import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitRoomName } from '../../src/museum/ui/fitName'

const measure = (line: string) => line.length * 0.5
const room = (w: number, h: number) => (top: number, bottom: number, width: number) => width <= w && Math.max(-top, bottom) <= h / 2

test('a name that has room stays as it is', () => {
  assert.deepEqual(fitRoomName('Library', 1, room(6, 4), measure), { lines: ['Library'], size: 1 })
})

test('a name a little too wide is drawn smaller and keeps clear of the walls', () => {
  const f = fitRoomName('Bookroom', 1, room(4.2, 4), measure)
  assert.deepEqual(f.lines, ['Bookroom'])
  assert.ok(f.size < 1 && f.size >= 0.6)
  assert.ok((measure('Bookroom') + 0.8) * f.size <= 4.2)
})

test('a name of two words takes two lines where that keeps it larger', () => {
  assert.deepEqual(fitRoomName('Reading hall', 1, room(4.6, 4), measure), { lines: ['Reading', 'hall'], size: 1 })
  assert.equal(fitRoomName('Reading hall', 1, room(6.5, 4), measure).lines.length, 1)
  assert.equal(fitRoomName('Reading hall', 1, room(5, 1.3), measure).lines.length, 1)
})

test('where no readable size fits the name stays as it was', () => {
  assert.deepEqual(fitRoomName('Parikrama', 1, room(1, 9), measure), { lines: ['Parikrama'], size: 1 })
})
