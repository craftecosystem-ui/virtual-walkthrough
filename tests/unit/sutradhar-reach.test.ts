/**
 * Lines that reach further than the museum (src/museum/sutradhar/settings.ts, REACH): the wind by the room one stands in, the
 * water by the hour, the picture and the film of the home page by the language. Heard while the visit goes on, and as made until set.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, it } from 'node:test'

process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'museum-reach-')), 'museum.sqlite')
for (const k of ['DATABASE_URL', 'USE_REMOTE', 'S3_BUCKET', 'VERCEL', 'SUTRADHAR_VALUES']) delete process.env[k]
const { cleanRows, hold } = await import('../../src/museum/sutradhar/settings')
const { updateOutdoor } = await import('../../src/museum/media/soundscape/outdoor')
type Frame = Parameters<typeof updateOutdoor>[0]
const row = (key: string, json: unknown, scope = 'museum') => ({ scope, key, json })
afterEach(() => hold(undefined))

/** Sound without a device: every knob stands at once where it is sent, and every node knows what it leads to. */
interface Knob { value: number }
interface Part { to: Part[]; gain: Knob }
function knob() {
  const k: Knob = { value: 0 }, turn = (v: number) => { k.value = v }
  return Object.assign(k, { cancelScheduledValues() {}, setValueAtTime: turn, linearRampToValueAtTime: turn, exponentialRampToValueAtTime: turn, setTargetAtTime: turn })
}
function node() {
  const n: Part = { to: [], gain: knob() }
  return Object.assign(n, { frequency: knob(), Q: knob(), positionX: knob(), positionY: knob(), positionZ: knob(), connect(d: Part) { n.to.push(d); return d }, disconnect() {}, start() {}, stop() {} })
}
// no recordings
globalThis.fetch = async () => new Response(null, { status: 404 })
function deaf() {
  const gains: Part[] = []
  const buffer = { duration: 3, getChannelData: () => new Float32Array(1) }
  const ctx = { currentTime: 10, sampleRate: 1, createGain: () => { const n = node(); gains.push(n); return n }, createPanner: node, createBiquadFilter: node, createOscillator: node, createBufferSource: node, createBuffer: () => buffer }
  return { ctx, gains, buffer }
}
/** A walk through rooms and hours; at each step how loud wind and water of the garden are, times what was made. */
function walk(steps: readonly (readonly [string, Frame['tod']])[]) {
  const { ctx, gains, buffer } = deaf()
  const bed = { morning: 0.016, midday: 0.035, golden: 0.02, dusk: 0.02, night: 0.025 }
  const heard = steps.map(([zone, tod]) => {
    ctx.currentTime += 20
    updateOutdoor({ ctx, out: { to: [] }, now: ctx.currentTime, horizon: ctx.currentTime, active: true, zone, x: 0, z: 0, tod, noise: { white: buffer, pink: buffer } } as unknown as Frame)
    // the water's own loudness is 0.035 too: it goes through what gives it its place, the wind does not
    const water = gains.find((g) => g.gain.value === 0.035 && g.to.length === 3)!.to[0].to[0]
    const wind = gains.filter((g) => g.gain.value === bed[tod] && g.to.length === 1).at(-1)!.to[0]
    return [wind.gain.value, water.gain.value]
  })
  // nothing of the scene goes on into the next walk
  updateOutdoor({ ctx: deaf().ctx, out: { to: [] }, now: 0, horizon: 0, active: false, zone: null, x: 0, z: 0, tod: 'midday', noise: {} } as unknown as Frame)
  return heard
}

it('lets the wind go by the room and the water by the hour, while one walks', () => {
  const way = [['courtyard', 'midday'], ['workshop', 'midday'], ['courtyard', 'midday'], ['courtyard', 'night'], ['workshop', 'night'], ['courtyard', 'morning']] as const
  assert.deepEqual(walk(way), way.map(() => [1, 1]), 'as made')
  hold(cleanRows([row('sound.wind', 0.5), row('sound.wind', 0, 'room:workshop'), row('sound.wind', 2, 'room:courtyard;hour:night'), row('sound.water', 0.4), row('sound.water', 0, 'museum;hour:night'), row('sound.water', 1.5, 'museum;hour:morning')]))
  assert.deepEqual(walk(way), [[0.5, 0.4], [0, 0.4], [0.5, 0.4], [2, 0], [0, 0], [0.5, 1.5]])
  // silent where one begins, and still there when it is wanted
  hold(cleanRows([row('sound.wind', 0), row('sound.wind', 1, 'room:workshop'), row('sound.water', 0), row('sound.water', 1, 'museum;hour:dusk')]))
  assert.deepEqual(walk([['courtyard', 'midday'], ['workshop', 'midday'], ['workshop', 'dusk']]), [[0, 0], [1, 0], [1, 1]])
})

it('takes them only where they are asked for', () => {
  for (const [k, v, s] of [['sound.water', 1, 'room:courtyard'], ['sound.wind', 1, 'museum;lang:hi'], ['sound.wind', 2.5, 'room:courtyard'], ['home.film', false, 'museum;hour:night'], ['home.picture', '/a.jpg', 'room:courtyard'], ['home.picture', '//a.org/a.jpg', 'museum;lang:hi']] as const) assert.equal(cleanRows([row(k, v, s)]), undefined, `${k} ${s}`)
})

it('gives each language its own picture and film at the top of the home page, else those of all', async () => {
  const { db } = await (await import('../../src/server/services')).services()
  const { SITE } = await import('../../src/site')
  const { forget } = await import('../../src/server/sutradhar')
  const { homePage } = await import('../../app/landing/homePage')
  const hero = async (...langs: ('en' | 'hi' | 'ur' | 'ta')[]) => Promise.all(langs.map(async (l) => (await homePage(l)).hero))
  const made = { picture: '', film: true }
  assert.deepEqual(await hero('en', 'hi'), [made, made])
  await db.run('CREATE TABLE sd_values (museum TEXT, scope TEXT, key TEXT, json TEXT)')
  for (const r of [row('home.picture', '/brand/hindi.jpg', 'museum;lang:hi'), row('home.film', false, 'museum;lang:ur')]) await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, r.scope, r.key, JSON.stringify(r.json)])
  process.env.SUTRADHAR_VALUES = '1'
  try {
    forget()
    assert.deepEqual(await hero('en', 'hi', 'ur', 'ta'), [made, { picture: '/brand/hindi.jpg', film: true }, { picture: '', film: false }, made])
    await db.run('INSERT INTO sd_values VALUES ($1, $2, $3, $4)', [SITE.id, 'museum', 'home.picture', '"/brand/all.jpg"'])
    forget()
    assert.deepEqual((await hero('en', 'hi', 'ta')).map((h) => h.picture), ['/brand/all.jpg', '/brand/hindi.jpg', '/brand/all.jpg'])
  } finally {
    delete process.env.SUTRADHAR_VALUES
    forget()
    await (db as unknown as { close?: () => unknown }).close?.()
  }
})
