/**
 * What clipping by the doorways (navigation/openView.ts) saves and whether it leaves anything out: at each place the same
 * page draws in turn by the lists of the rooms alone, whole rooms by sight, and by sight and clipped. Every doorway, from
 * both sides. "Missing" are the points that two pictures of the whole rooms agree on and the clipped one between them does
 * not: a cloud that drifts on is not among them. Milliseconds count only on a machine with a graphics chip of its own.
 *   npx tsx scripts/look/clip.mjs <base> <outDir> [tier] [rounds] [places, as a pattern: 'atrium|7-courtyard']
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { DOORS } from '../../src/museum/config/doors.ts'
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', out = 'out', tier = 'medium', rounds = '1', only = ''] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const heading = (dx, dz) => (Math.atan2(dx, -dz) * 180) / Math.PI
const places = { 'middle-from-d': [-14, -12, 85, 0], atrium: [0, 18.5, 0, 0] }
DOORS.forEach((d, n) => {
  for (const side of [1, -1]) for (const [far, along] of [[1.8, 0], [2.2, 1.1], [2.2, -1.1]]) {
    const x = d.x + d.uz * side * far + d.ux * along, z = d.z + d.ux * side * far + d.uz * along
    places[`${n}-${d.rooms.join('-')}-${side > 0 ? 'a' : 'b'}${along > 0 ? '-right' : along < 0 ? '-left' : ''}`] = [x, z, heading(d.x - x, d.z - z), 0]
  }
})
for (const id of Object.keys(places)) if (!new RegExp(only).test(id)) delete places[id]
const MODES = ['lists', 'rooms', 'clipped']
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1]
const browser = await open(['--disable-gpu-vsync', '--disable-frame-rate-limit'])
try {
  const page = await browser.newPage()
  page.on('console', (m) => /context.?lost|shader error/i.test(m.text()) && console.log('WRONG', m.text().slice(0, 160)))
  await enter(page, base, tier)
  await page.evaluate(() => window.__museum.store.getState().setTimeOfDay('midday'))
  await page.addStyleTag({ content: 'body *{visibility:hidden!important}canvas{visibility:visible!important}' })
  await sleep(8000)
  const look = async (mode) => {
    await page.evaluate((m) => { window.__museum.culling.mode = m }, mode)
    await sleep(400)
  }
  const cost = () => page.evaluate(async () => {
    const gl = window.__museum.gl, gaps = [], programs = gl.info.programs.length
    gl.info.autoReset = false
    gl.info.reset()
    let last = performance.now()
    for (let k = 0; k < 40; k++) { await new Promise(requestAnimationFrame); const now = performance.now(); gaps.push(now - last); last = now }
    const said = { calls: Math.round(gl.info.render.calls / 40), triangles: Math.round(gl.info.render.triangles / 40), programs, dead: gl.getContext().isContextLost() }
    gl.info.autoReset = true
    return { ...said, ms: gaps.sort((a, b) => a - b)[20] }
  })
  const shot = async (id, mode) => { await look(mode); return page.screenshot({ path: path.join(out, `${id}-${mode}.png`) }) }
  const pixels = (s) => sharp(s).removeAlpha().raw().toBuffer()
  const differ = (p, q, i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24
  const missing = async (a, b, c) => {
    const [p, q, r] = await Promise.all([a, b, c].map(pixels))
    let n = 0
    for (let i = 0; i < p.length; i += 3) if (!differ(p, r, i) && differ(p, q, i) && differ(r, q, i)) n++
    return n
  }
  let wrong = 0
  for (const [id, at] of Object.entries(places)) {
    await page.evaluate((v) => window.__museum.teleport(...v), at)
    await look('clipped')
    await sleep(2000)
    const said = { lists: [], rooms: [], clipped: [] }
    for (let round = 0; round < +rounds; round++) for (const mode of MODES) { await look(mode); said[mode].push(await cost()) }
    const whole = await shot(id, 'rooms'), clipped = await shot(id, 'clipped'), again = await shot(id, 'rooms')
    for (const m of MODES) console.log(`${tier} ${id} ${m}: ${middle(said[m].map((s) => s.ms)).toFixed(1)} ms (${said[m].map((s) => s.ms.toFixed(1)).join(' ')}), ${said[m].at(-1).calls} calls, ${said[m].at(-1).triangles} triangles, ${said[m].at(-1).programs} programs${said[m].some((s) => s.dead) ? ', WRONG: context lost' : ''}`)
    const lost = await missing(whole, clipped, again)
    await look('clipped')
    // what is held back while the picture is drawn: none would mean that nothing was tried
    const held = await page.evaluate(() => new Promise((done) => {
      const list = window.__museum.culling.hidden, own = list.push
      let n = 0
      list.push = function (...a) { n++; return own.apply(this, a) }
      requestAnimationFrame(() => { n = 0; requestAnimationFrame(() => { delete list.push; done(n) }) })
    }))
    if (lost) wrong++
    console.log(`${tier} ${id} ${lost ? 'WRONG' : 'right'}: ${lost} points missing, ${held} things held back${held ? '' : ' (nothing tried)'}`)
  }
  console.log(`${tier} DONE: ${Object.keys(places).length} places, ${wrong} with points missing`)
} finally {
  await browser.close()
}
