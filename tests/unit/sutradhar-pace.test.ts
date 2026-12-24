/** What is sent about a room's speed (src/museum/sutradhar/pace.ts): one middle number, once a room, and nothing where it must be silent. */
import assert from 'node:assert/strict'
import { it, mock } from 'node:test'

process.env.NEXT_PUBLIC_SUTRADHAR_HERE = '1'
const { SITE } = await import('../../src/site')
const { mayMeasure, middleOf, startPace } = await import('../../src/museum/sutradhar/pace')

it('takes the middle, and nothing it would be refused for', () => {
  assert.equal(middleOf([16.7, 16.6, 16.7, 16.8, 16.7, 900, 16.7, 16.6, 16.8, 16.7, 16.7]), 16.7)
  assert.equal(middleOf([16, 17, 16]), null)
  assert.equal(middleOf(Array(20).fill(1500)), null)
  assert.equal(middleOf(Array(20).fill(0.5)), null)
})
it('is silent for who asks for it, without the office, for test tools and in a page the office opened', () => {
  assert.equal(mayMeasure({}, '', '/sutradhar', false), true)
  assert.equal(mayMeasure({ doNotTrack: '1' }, '', '/sutradhar', false), false)
  assert.equal(mayMeasure({ globalPrivacyControl: true }, '', '/sutradhar', false), false)
  assert.equal(mayMeasure({}, '?noanalytics', '/sutradhar', false), false)
  assert.equal(mayMeasure({}, '', null, false), false)
  assert.equal(mayMeasure({}, '', '/sutradhar', true), false)
})
it('measures each room once, only while one walks in it, and sends three fields', () => {
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  let now = 0, id = 0, asked = new Map<number, (t: number) => void>(), here: { room: string; tier: string } | null = null
  const sent: [string, string][] = []
  const w = { location: { origin: 'https://m.test', search: '', pathname: '/gallery' }, parent: null as unknown }
  w.parent = w
  const put = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
  put('window', w); put('location', w.location)
  put('navigator', { sendBeacon: (u: string, b: string) => sent.push([u, b]) })
  put('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} })
  put('performance', { now: () => now })
  put('requestAnimationFrame', (f: (t: number) => void) => { asked.set(++id, f); return id })
  put('cancelAnimationFrame', (i: number) => asked.delete(i))
  const real = crypto.getRandomValues
  crypto.getRandomValues = ((a: Uint8Array) => a.fill(0)) as never
  const run = (s: number) => { for (let i = 0; i < s * 50; i++) { now += 20; mock.timers.tick(20); const l = asked; asked = new Map(); for (const f of l.values()) f(now) } }
  const stop = startPace(() => here)
  try {
    run(20); assert.equal(asked.size, 0, 'nobody walks yet')
    here = { room: 'a', tier: 'low' }; run(6); here = { room: 'b', tier: 'low' }; run(20) // a was left too soon
    here = { room: 'b', tier: 'high' }; run(20); assert.equal(asked.size, 0, 'b was measured already')
    here = { room: 'a', tier: 'high' }; run(20)
    assert.deepEqual(sent, [['b', 'low'], ['a', 'high']].map(([room, tier]) => [`/sutradhar/api/v1/museums/${SITE.id}/pace`, JSON.stringify({ room, tier, ms: 20 })]))
  } finally { stop(); crypto.getRandomValues = real; mock.timers.reset() }
})
