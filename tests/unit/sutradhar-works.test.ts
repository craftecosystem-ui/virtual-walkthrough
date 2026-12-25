/** What curators decide about single works and rooms in Sutradhar (src/museum/sutradhar/works.ts, rooms.ts). */
import assert from 'node:assert/strict'
import { afterEach, it } from 'node:test'
import { ARTWORKS } from '../../src/museum/config/artworks'
import { CLOSABLE, DOORS } from '../../src/museum/config/doors'
import { FRAME_STYLES } from '../../src/museum/config/frames'
import { ZONES, zoneAt } from '../../src/museum/config/layout'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { COLLIDERS, setGates } from '../../src/museum/navigation/collision'
import { standingPlace, wayTo } from '../../src/museum/navigation/way'
import { arrival, isClosed } from '../../src/museum/sutradhar/rooms'
import { cleanRows, hold, stand } from '../../src/museum/sutradhar/settings'
import { dayNow, framed, hideWorks, inOrder, relatedTo } from '../../src/museum/sutradhar/works'
import { zoneName } from '../../src/museum/i18n/content'

type P = { x: number; z: number }
const way = (a: P, b: P) => wayTo(standingPlace(a.x, a.z), standingPlace(b.x, b.z)) !== null
const row = (key: string, json: unknown, scope = 'museum') => ({ scope, key, json })
afterEach(() => { hold(undefined); setGates([]) })

it('shows a work from its first day to its last, and never hides what carries the scene', () => {
  const list = () => ({ objects: [{ id: 'a' }, { id: 'b' }, { id: 'c', kind: 'spectacle' }] })
  const on = (day: string, ...rows: ReturnType<typeof row>[]) => { const l = list(); hideWorks(rows, l, day); return l.objects.map((x) => x.id).join('') }
  assert.equal(on('2027-01-10'), 'abc')
  assert.equal(on('2027-01-10', row('works.shown', false, 'work:objects/a'), row('works.shown', false, 'work:objects/c')), 'bc')
  const loan = [row('works.from', '2027-01-10', 'work:objects/a'), row('works.until', '2027-01-20', 'work:objects/a')]
  assert.deepEqual(['2027-01-09', '2027-01-10', '2027-01-20', '2027-01-21'].map((d) => on(d, ...loan)), ['bc', 'abc', 'abc', 'bc'])
  assert.equal(dayNow(new Date('2027-01-09T18:29:00Z')), '2027-01-09')
  assert.equal(dayNow(new Date('2027-01-09T18:31:00Z')), '2027-01-10', 'the day begins at midnight in India')
})

it('takes what is said of one work or room only for one work or room', () => {
  for (const [k, v] of [['works.shown', false], ['rooms.name', 'A'], ['works.from', '2027-01-01']] as const) for (const s of ['museum', '*', 'exhibition:x']) assert.equal(cleanRows([row(k, v, s)]), undefined, `${k} ${s}`)
  for (const v of ['2027-02-30', '1.1.2027', 5]) assert.equal(cleanRows([row('works.from', v, 'work:objects/a')]), undefined, String(v))
  for (const v of ['http://a.org', 'javascript:x', '//a.org']) assert.equal(cleanRows([row('works.sale', v, 'work:objects/a')]), undefined, v)
  assert.ok(cleanRows([row('works.sale', 'https://a.org/b?c=1', 'work:objects/a')]))
})

it('orders, relates and frames, and changes nothing when nothing is set', () => {
  const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], ids = (rows: ReturnType<typeof row>[]) => inOrder(rows, 'objects', l).map((x) => x.id).join('')
  assert.equal(ids([]), 'abc')
  assert.equal(ids([row('works.order', -1, 'work:objects/c'), row('works.order', 2, 'work:objects/a')]), 'cba')
  const f = FRAME_STYLES['dark-wood']
  assert.equal(framed(f, 'x', 'r'), f)
  hold([row('works.related', ['objects/one', 'nonsense', 'artworks/two'], 'work:artworks/x'), row('works.frameWidth', 2, 'room:r'), row('works.frameColour', '#102030', 'work:artworks/x')])
  assert.deepEqual(relatedTo('artwork', 'x'), [{ kind: 'object', id: 'one' }, { kind: 'artwork', id: 'two' }])
  assert.deepEqual([framed(f, 'x', 'r').frameWidth, framed(f, 'x', 'r').color, framed(f, 'x', 'r').material], [f.frameWidth * 2, '#102030', 'paint'])
  assert.equal(framed(f, 'y', 'elsewhere'), f)
  assert.ok(ARTWORKS.length && SCENE_OBJECTS.length)
})

it('closes a room: its doors stop every way in, all others stay, and it opens again', () => {
  const before = COLLIDERS.length, start = ZONES[0].spawn
  const reached = ZONES.filter((z) => way(start, z.spawn))
  for (const room of CLOSABLE) {
    const z = ZONES.find((x) => x.id === room)!
    assert.ok(way(start, z.spawn), `${room} cannot be reached at all`)
    for (const d of DOORS.filter((x) => x.rooms.includes(room))) {
      const side = [1, -1].map((s) => zoneAt(d.x + s * d.uz * 1.2, d.z - s * d.ux * 1.2)?.id)
      assert.ok(side.includes(z.id), `the door of ${room} at ${d.x}, ${d.z} lies between ${side}`)
    }
    setGates(DOORS.filter((x) => x.rooms.includes(room)))
    assert.ok(!way(start, z.spawn), `one still gets into ${room}`)
    for (const other of reached.filter((x) => x.id !== room)) assert.ok(way(start, other.spawn), `${other.id} is shut off by ${room}`)
    setGates([])
    assert.equal(COLLIDERS.length, before)
  }
  hold([row('rooms.closed', [CLOSABLE[0]], 'museum;quality:low')])
  stand({ quality: 'low' }); assert.ok(isClosed(CLOSABLE[0]))
  stand({ quality: 'high' }); assert.ok(!isClosed(CLOSABLE[0]))
  assert.equal(cleanRows([row('rooms.closed', [ZONES[0].id])]), undefined, 'a room one must pass cannot be closed')
})

it('names a room and lets one arrive elsewhere in it, but never outside it', () => {
  const z = ZONES[0]
  assert.equal(arrival(z), z.spawn)
  const own = zoneName(z.id, 'en')
  hold([row('rooms.name', 'Another name', `room:${z.id}`), row('rooms.name', 'एक नाम', `room:${z.id};lang:hi`), row('rooms.arrive', [500, 0, 500], `room:${z.id}`), row('rooms.turn', 90, `room:${z.id}`)])
  assert.deepEqual([zoneName(z.id, 'en'), zoneName(z.id, 'hi'), zoneName(ZONES[1].id, 'en') === 'Another name'], ['Another name', 'एक नाम', false])
  assert.notEqual(own, 'Another name')
  assert.deepEqual([arrival(z).x, arrival(z).z, arrival(z).yawDeg], [z.spawn.x, z.spawn.z, (z.spawn.yawDeg + 90) % 360])
  hold([row('rooms.arrive', [z.spawn.x + 0.5, 0, z.spawn.z], `room:${z.id}`)])
  assert.ok(Math.abs(arrival(z).x - z.spawn.x - 0.5) < 1e-9)
})
