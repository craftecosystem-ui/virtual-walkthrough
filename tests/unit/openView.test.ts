/** What is seen past the walls (navigation/openView.ts), against single lines of sight through the walls themselves. */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { clear } from '../../scripts/sight'
import { ARTWORKS } from '../../src/museum/config/artworks'
import { DOORS } from '../../src/museum/config/doors'
import { surfacePoint, zoneAt, ZONES, type ZoneId } from '../../src/museum/config/layout'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { viewFrom, type Box } from '../../src/museum/navigation/openView'
import { BLOCKERS } from '../../src/museum/navigation/blockers'

const box = (minX: number, maxX: number, minZ: number, maxZ: number, top = 2, bottom = 0): Box => ({ minX, maxX, minZ, maxZ, top, bottom })
const around = (x: number, y: number, z: number, r: number): Box => box(x - r, x + r, z - r, z + r, y + r, y - r)
const things: { id: string; zone: ZoneId | undefined; box: Box }[] = [
  ...ARTWORKS.map((a) => { const [x, y, z] = surfacePoint(a.placement.surface, a.placement.at, 1.6, 0.35).position; return { id: a.id, zone: zoneAt(x, z)?.id, box: around(x, y, z, 0.3) } }),
  ...SCENE_OBJECTS.map((o) => ({ id: o.id, zone: o.zone as ZoneId, box: around(o.position[0], 1, o.position[2], 0.4) })),
]
/** A line of sight to some of a box's own points. */
const seen = (x: number, y: number, z: number, b: Box) => {
  for (const u of [0.02, 0.5, 0.98]) for (const v of [0.02, 0.5, 0.98]) for (const w of [0.02, 0.98]) if (clear([x, y, z], [b.minX + (b.maxX - b.minX) * u, b.bottom! + (b.top - b.bottom!) * w, b.minZ + (b.maxZ - b.minZ) * v])) return true
  return false
}

it('hides a box behind one wall, behind two that meet, and shows it past the end or over the top', () => {
  const b = box(-0.5, 0.5, 5, 6)
  assert.equal(viewFrom([], 0, 1.6, 0)(b), true)
  assert.equal(viewFrom([box(-2, 2, 2, 2.2, 4)], 0, 1.6, 0)(b), false)
  assert.equal(viewFrom([box(-2, 0, 2, 2.2, 4), box(0, 2, 2, 2.2, 4)], 0, 1.6, 0)(b), false)
  assert.equal(viewFrom([box(-2, 0, 2, 2.2, 4), box(0.05, 2, 2, 2.2, 4)], 0, 1.6, 0)(b), true)
  assert.equal(viewFrom([box(-2, 2, 2, 2.2, 1.7)], 0, 1.6, 0)({ ...b, top: 3 }), true)
  assert.equal(viewFrom([box(-2, 2, 2, 2.2, 1.7)], 0, 1.6, 0)({ ...b, top: 1.5 }), false)
  assert.equal(viewFrom([box(-2, 2, 8, 8.2, 4)], 0, 1.6, 0)(b), true)
})
it('answers the same whichever way the eye looks', () => {
  for (let k = 0; k < 4; k++) {
    const t = (b: Box): Box => { let q = b; for (let i = 0; i < k; i++) q = { ...q, minX: -q.maxZ, maxX: -q.minZ, minZ: q.minX, maxZ: q.maxX }; return q }
    assert.equal(viewFrom([t(box(-2, 2, 2, 2.2, 4))], 0, 1.6, 0)(t(box(-0.5, 0.5, 5, 6))), false)
    assert.equal(viewFrom([t(box(-2, 0.4, 2, 2.2, 4))], 0, 1.6, 0)(t(box(-0.5, 1.5, 5, 6))), true)
  }
})
it('never leaves out a thing a line of sight reaches: from the whole floor and from every doorway', () => {
  const eyes: [number, number][] = []
  for (const r of ZONES) for (let x = r.rect.minX + 0.63; x < r.rect.maxX; x += 1.7) for (let z = r.rect.minZ + 0.57; z < r.rect.maxZ; z += 1.6) eyes.push([x, z])
  for (const d of DOORS) for (let s = -6; s <= 6; s += 0.4) for (const side of [-0.8, 0, 0.8]) eyes.push([d.x + d.uz * s + d.ux * d.half * side, d.z + d.ux * s + d.uz * d.half * side])
  let kept = 0, held = 0
  for (const [x, z] of eyes) for (const y of [1.3, 1.62, 1.95]) {
    if (BLOCKERS.some((w) => x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ)) continue
    const view = viewFrom(BLOCKERS, x, y, z)
    for (const t of things) {
      const shown = view(t.box)
      if (shown) kept++; else { held++; assert.ok(!seen(x, y, z, t.box), `${t.id} from ${x.toFixed(2)} ${y} ${z.toFixed(2)}`) }
    }
  }
  console.log(`of ${kept + held} questions ${held} answered "out of sight"`)
  assert.ok(held > kept)
})
