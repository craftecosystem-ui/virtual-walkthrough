/**
 * Click-to-walk (src/museum/navigation/way.ts): between any two rooms there is a way on foot, and a
 * visitor who follows it as VisitorController does arrives without being stopped by anything.
 *
 * npm test
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MUSEUM } from '../../src/museum/config/museum'
import { ZONES } from '../../src/museum/config/layout'
import { COLLIDERS, resolveCircle } from '../../src/museum/navigation/collision'
import { legOf, standingPlace, wayTo, type Spot } from '../../src/museum/navigation/way'

const V = MUSEUM.visitor

/** Walks like the controller: same speed, smoothing and collisions. Seconds taken, or null when stopped. */
function walk(from: Spot, to: Spot): number | null {
  const via = wayTo(from, to)
  if (!via) return null
  const t = { ...to, via }
  const at = { ...from }
  let vx = 0
  let vz = 0
  const dt = 1 / 60
  const total = legOf(t, at).left
  for (let s = 0; s < total / V.walkSpeed + 5; s += dt) {
    const leg = legOf(t, at)
    if (leg.last && leg.dist < 0.06) return s
    const sp = V.walkSpeed * 1.1 * Math.min(1, leg.left / 0.7)
    const a = 1 - Math.exp(-V.acceleration * dt)
    vx += ((leg.x - at.x) / leg.dist * sp - vx) * a
    vz += ((leg.z - at.z) / leg.dist * sp - vz) * a
    const p = resolveCircle(at.x + vx * dt, at.z + vz * dt, V.collisionRadius)
    vx = (p.x - at.x) / dt
    vz = (p.z - at.z) / dt
    Object.assign(at, p)
  }
  return null
}

describe('wayTo', () => {
  const spawns = ZONES.map((z) => ({ id: z.id, ...standingPlace(z.spawn.x, z.spawn.z) }))

  it('leads from every room to every other', () => {
    for (const a of spawns) for (const b of spawns) if (a !== b) assert.ok(walk(a, b) !== null, `${a.id} → ${b.id}`)
  })

  it('goes round every table, plinth and bench', () => {
    let round = 0
    for (const c of COLLIDERS) {
      if (!/^(table|object|bench|video-stand)/.test(c.id)) continue
      const z = (c.minZ + c.maxZ) / 2
      const from = { x: c.minX - 0.7, z }
      const to = { x: c.maxX + 0.7, z }
      const free = (p: Spot) => Math.hypot(standingPlace(p.x, p.z).x - p.x, standingPlace(p.x, p.z).z - p.z) < 1e-6
      if (!free(from) || !free(to)) continue
      const way = wayTo(from, to)
      if (!way) continue // stands in a corner of its own
      assert.ok(way.length > 0, `${c.id}: the straight line leads through it`)
      assert.ok(walk(from, to) !== null, `${c.id}: stopped on the way round`)
      round++
    }
    assert.ok(round > 20, `only ${round} obstacles tried`)
  })

  it('leads in between two rows of seats, and out again', () => {
    const door = spawns.find((a) => a.id === 'theatre')!
    const seat = { x: -22.6, z: 13.4 }
    assert.ok(walk(door, seat) !== null, 'not in')
    assert.ok(walk(seat, door) !== null, 'not out')
  })

  it('is straight when nothing is in the way', () => {
    assert.deepEqual(wayTo({ x: 0, z: 18.6 }, { x: 0, z: 17.6 }), [])
  })

  it('is found quickly enough for a click', () => {
    const t0 = performance.now()
    for (const a of spawns) wayTo(spawns[0], a)
    assert.ok((performance.now() - t0) / spawns.length < 50)
  })
})

describe('legOf', () => {
  it('passes the corners in order and counts what is left', () => {
    const t = { x: 4, z: 4, via: [{ x: 4, z: 0 }] }
    assert.deepEqual(legOf(t, { x: 0, z: 0 }), { x: 4, z: 0, dist: 4, left: 8, last: false })
    assert.deepEqual(legOf(t, { x: 3.9, z: 0 }).last, true)
    assert.equal(t.via.length, 0)
  })
})
