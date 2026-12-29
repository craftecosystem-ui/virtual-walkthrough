/** Whatever a doorway shows is drawn: the table of what is seen from where (navigation/sight.ts) against the walls themselves. */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { clear } from '../../scripts/sight'
import { ARTWORKS } from '../../src/museum/config/artworks'
import { DECOR } from '../../src/museum/config/decor'
import { DOORS } from '../../src/museum/config/doors'
import { surfacePoint, SURFACES, ZONE_VISIBILITY, ZONES, zoneAt, type ZoneId } from '../../src/museum/config/layout'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { seenFrom } from '../../src/museum/navigation/sight'

type P = [number, number, number]
interface Thing { id: string; zones: readonly ZoneId[]; at: P[]; faces?: readonly [number, number] }
const things: Thing[] = [
  ...ARTWORKS.map((a) => ({ id: a.id, zones: [SURFACES[a.placement.surface].zone], faces: SURFACES[a.placement.surface].normal, at: [-0.6, 0, 0.6].flatMap((d) => [1, 1.6, 2.3].map((y) => surfacePoint(a.placement.surface, a.placement.at + d, y, 0.04).position as P)) })),
  ...DECOR.flatMap((g) => g.treatments.flatMap((t): Thing[] => {
    if (!('face' in t)) return []
    const { axis, plane: at, normal: sign } = t.face, list: P[] = [], y = (t.y[0] + t.y[1]) / 2
    for (let a = t.run[0] + 0.1; a < t.run[1]; a += 0.7) list.push(axis === 'x' ? [at + sign * 0.03, y, a] : [a, y, at + sign * 0.03])
    return [{ id: `${t.type} of ${g.id}`, zones: g.zones, faces: axis === 'x' ? [sign, 0] : [0, sign], at: list }]
  })),
  ...SCENE_OBJECTS.map((o) => ({ id: o.id, zones: [o.zone as ZoneId], at: [0.4, 1.2, 1.9].map((y) => [o.position[0], y, o.position[2]] as P) })),
]
const missing = (x: number, z: number, drawn = seenFrom(x, z)): string[] => {
  if (!drawn) return []
  return things.filter((t) => !t.zones.some((q) => drawn.has(q)) && t.at.some((p) => (!t.faces || (x - p[0]) * t.faces[0] + (z - p[2]) * t.faces[1] > 0) && clear([x, 1.62, z], p))).map((t) => t.id)
}

it('draws all that is seen through a doorway, from both sides and in it', () => {
  for (const d of DOORS) for (let s = -6; s <= 6; s += 0.4) for (const side of [-0.8, 0, 0.8]) {
    const x = d.x + d.uz * s + d.ux * d.half * side, z = d.z + d.ux * s + d.uz * d.half * side
    assert.deepEqual(missing(x, z), [], `${d.rooms.join(' and ')}, ${s.toFixed(1)} m from the doorway`)
  }
})
it('draws all that is seen from anywhere on the floor', () => {
  for (const r of ZONES) for (let x = r.rect.minX + 0.63; x < r.rect.maxX; x += 2.3) for (let z = r.rect.minZ + 0.57; z < r.rect.maxZ; z += 2.1) assert.deepEqual(missing(x, z), [], `${r.id} ${x.toFixed(1)} ${z.toFixed(1)}`)
})
it('finds what the lists of the rooms alone would leave out', () => {
  const d = DOORS.find((q) => q.rooms[0] === 'courtyard')!, x = d.x + 1.8
  assert.ok(missing(x, d.z, new Set(ZONE_VISIBILITY.courtyard)).length > 0); assert.deepEqual(missing(x, d.z), [])
})
it('knows every room a visitor is brought to, and always draws the room one stands in', () => {
  for (const r of ZONES) { const seen = seenFrom(r.spawn.x, r.spawn.z); assert.ok(seen, r.id); const own = zoneAt(r.spawn.x, r.spawn.z); assert.ok(own && seen.has(own.id), r.id) }
})
it('still leaves out what no line of sight reaches', () => { assert.ok(!seenFrom(-20, 15)!.has('courtyard')); assert.ok(!seenFrom(20, -30)!.has('theatre')); assert.equal(seenFrom(999, 0), undefined) })
