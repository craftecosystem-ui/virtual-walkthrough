import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chooseWork, type Eye } from '../../src/museum/interaction/choose'
import type { InteractiveItem } from '../../src/museum/interaction/registry'

const work = (id: string, x: number, z: number, more: Partial<InteractiveItem> = {}): InteractiveItem => ({
  id,
  kind: 'object',
  title: id,
  center: [x, 1.1, z],
  normal: [0, 0, 1],
  size: [0.3, 0.4],
  ...more,
})
const eye = (yawDeg = 0, pitchDeg = 0): Eye => ({ x: 0, y: 1.6, z: 0, yaw: (yawDeg * Math.PI) / 180, pitch: (pitchDeg * Math.PI) / 180 })
const seen = () => false
const name = (works: InteractiveItem[], e: Eye, current: InteractiveItem | null = null) => chooseWork(works, e, current, seen)?.id ?? null

test('the work in the middle is named, not a nearer neighbour', () => {
  const near = work('near', -0.55, -0.8)
  const middle = work('middle', 0, -1.7)
  assert.equal(name([near, middle], eye(0, -15)), 'middle')
  assert.equal(name([middle, near], eye(0, -15)), 'middle')
  assert.equal(name([near, middle], eye(35, -25)), 'near')
})

test('the height of the look counts', () => {
  const low = work('low', 0, -1.2, { center: [0, 0.9, -1.2] })
  const high = work('high', 0, -1.4, { center: [0, 1.7, -1.4] })
  assert.equal(name([low, high], eye(0, 3)), 'high')
  assert.equal(name([low, high], eye(0, -30)), 'low')
})

test('of two works one behind the other the nearer is named', () => {
  assert.equal(name([work('back', 0, -2.4), work('front', 0, -1.2)], eye(0, -18)), 'front')
})

test('looking at the end of a wide work names it, not the small one beside it', () => {
  const wide = work('wide', -1, -1.8, { size: [2.4, 1.2] })
  const small = work('small', 0.6, -1.8)
  assert.equal(name([small, wide], eye(0, -5)), 'wide')
})

test('between two works at about the same angle the name stays', () => {
  const left = work('left', -0.35, -1.4)
  const right = work('right', 0.35, -1.4)
  for (const turn of [-0.6, -0.3, 0, 0.3, 0.6]) {
    assert.equal(name([left, right], eye(turn, -15), left), 'left')
    assert.equal(name([left, right], eye(turn, -15), right), 'right')
  }
  assert.equal(name([left, right], eye(-10, -15), left), 'right')
  assert.equal(name([left, right], eye(10, -15), right), 'left')
})

test('nothing is named from afar, from behind, with the back turned or through a wall', () => {
  const w = work('work', 0, -1.5)
  assert.equal(name([w], eye(0, -15)), 'work')
  assert.equal(name([work('far', 0, -3.6)], eye()), null)
  assert.equal(name([work('turned', 0, -1.5, { normal: [0, 0, -1] })], eye()), null)
  assert.equal(name([w], eye(180)), null)
  assert.equal(chooseWork([w], eye(0, -15), null, () => true), null)
})
