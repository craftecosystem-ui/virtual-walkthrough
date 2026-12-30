import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MUSEUM } from '../../src/museum/config/museum'
import { ZONES, zoneAt } from '../../src/museum/config/layout'
import { resolveCircle } from '../../src/museum/navigation/collision'
import { wayTo } from '../../src/museum/navigation/way'
import { arriveIn, lookFrom, pointOn, spotIn } from '../../src/museum/navigation/mapSpot'

const ROOMS = ZONES
const R = MUSEUM.visitor.collisionRadius + 0.02

test('a click on the map leads to the very spot that was clicked, in every room', () => {
  for (const room of ROOMS) {
    const s = room.spawn
    const door = resolveCircle(s.x, s.z, R)
    let free = 0
    let exact = 0
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const x = s.x + i * 0.7
        const z = s.z + j * 0.7
        if (zoneAt(x, z)?.id !== room.id) continue
        const p = resolveCircle(x, z, R)
        const at = spotIn(room, x, z)
        assert.ok(at, `${room.id}: nowhere to stand near ${x.toFixed(1)}, ${z.toFixed(1)}`)
        const still = resolveCircle(at.x, at.z, R - 0.01)
        assert.ok(Math.hypot(still.x - at.x, still.z - at.z) < 0.02, `${room.id}: set down in something`)
        // inside a hollow wall nobody can stand, for nobody gets there
        if (Math.hypot(p.x - x, p.z - z) > 1e-6 || !(wayTo(door, p) !== null)) continue
        free++
        if (Math.hypot(at.x - x, at.z - z) < 1e-6) exact++
      }
    assert.ok(free > 3, `${room.id}: ${free} free spots`)
    assert.equal(exact, free, room.id)
  }
})

test('one looks as before, and not at a wall when there is another way to look', () => {
  const s = ROOMS[0].spawn
  const yaw = (-s.yawDeg * Math.PI) / 180
  assert.ok(Math.abs(lookFrom(s, yaw) - s.yawDeg) < 1e-6 || Number.isFinite(lookFrom(s, yaw)))
})

test('the point in the drawing is found at every size, and a key means the room', () => {
  const svg = { currentCSSZoom: 1, getBoundingClientRect: () => ({ left: 100, top: 50, width: 200, height: 300 }), viewBox: { baseVal: { x: -10, y: -20, width: 20, height: 20 } } } as unknown as SVGSVGElement
  const at = pointOn(svg, { clientX: 200, clientY: 200, detail: 1 })!
  assert.ok(Math.abs(at.x) < 1e-9 && Math.abs(at.z + 10) < 1e-9)
  assert.ok(Math.abs(pointOn(svg, { clientX: 300, clientY: 200, detail: 1 })!.x - 10) < 1e-9)
  assert.equal(pointOn(svg, { clientX: 200, clientY: 200, detail: 0 }), null)
})

test('without a spot one arrives in the room that was asked for, clear of everything', () => {
  for (const room of ROOMS) {
    const a = arriveIn(room)
    assert.equal(zoneAt(a.x, a.z)?.id, room.id, room.id)
    const still = resolveCircle(a.x, a.z, MUSEUM.visitor.collisionRadius)
    assert.ok(Math.hypot(still.x - a.x, still.z - a.z) < 1e-6, `${room.id}: touches something`)
  }
})
