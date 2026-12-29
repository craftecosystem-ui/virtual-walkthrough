/**
 * What clipping by the doorways (navigation/openView.ts) saves and whether it leaves anything out: at each place the same
 * page draws in turn by the lists of the rooms alone, whole rooms by sight, and by sight and clipped.
 *   npx tsx scripts/look/clip.mjs <base> <outDir> [tier]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { DOORS } from '../../src/museum/config/doors.ts'
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', out = 'out', tier = 'medium'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const heading = (dx, dz) => (Math.atan2(dx, -dz) * 180) / Math.PI
const places = { 'middle-from-d': [-14, -12, 85, 0] }
for (const room of ['courtyard', 'gallery-d', 'theatre']) for (const side of [1, -1]) {
  const d = DOORS.find((q) => q.rooms.at(-1) === room || q.rooms[0] === room)
  for (const [far, along] of [[1.8, 0], [2.2, 1.1]]) {
    const x = d.x + d.uz * side * far + d.ux * along, z = d.z + d.ux * side * far + d.uz * along
    places[`${room}-${side > 0 ? 'a' : 'b'}-${far}`] = [x, z, heading(d.x - x, d.z - z), 0]
  }
}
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
    await sleep(700)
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
  const apart = async (a, b) => {
    const [p, q] = await Promise.all([a, b].map((s) => sharp(s).removeAlpha().raw().toBuffer()))
    let n = 0
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++
    return n
  }
  for (const [id, at] of Object.entries(places)) {
    await page.evaluate((v) => window.__museum.teleport(...v), at)
    await look('clipped')
    await sleep(2500)
    const said = { lists: [], rooms: [], clipped: [] }
    for (let round = 0; round < 3; round++) for (const mode of MODES) { await look(mode); said[mode].push(await cost()) }
    const whole = await shot(id, 'rooms'), clipped = await shot(id, 'clipped'), again = await shot(id, 'rooms'), old = await shot(id, 'lists')
    for (const m of MODES) console.log(`${tier} ${id} ${m}: ${middle(said[m].map((s) => s.ms)).toFixed(1)} ms (${said[m].map((s) => s.ms.toFixed(1)).join(' ')}), ${said[m][2].calls} calls, ${said[m][2].triangles} triangles, ${said[m][2].programs} programs${said[m].some((s) => s.dead) ? ', WRONG: context lost' : ''}`)
    console.log(`${tier} ${id} points that differ from whole rooms: clipped ${await apart(whole, clipped)}, the same again ${await apart(whole, again)}, lists ${await apart(whole, old)}`)
  }
} finally {
  await browser.close()
}
