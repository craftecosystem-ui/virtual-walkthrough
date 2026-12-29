/**
 * What clipping by the doorways (navigation/openView.ts) saves and whether it leaves anything out: at each place the same
 * page draws in turn by the lists of the rooms alone, whole rooms by sight, and by sight and clipped. Every doorway, from
 * both sides. "Missing" are the points where the clipped picture differs from the whole one of the very same moment (Low and
 * Medium; High draws through the composer and is only timed). Milliseconds count only on a machine with a graphics chip of
 * its own; 0 rounds leave them out. A museum from before the clipping has no such ways and is only timed, as 'before'.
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
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1]
const browser = await open(['--disable-gpu-vsync', '--disable-frame-rate-limit'])
try {
  const page = await browser.newPage()
  page.on('console', (m) => /context.?lost|shader error/i.test(m.text()) && console.log('WRONG', m.text().slice(0, 160)))
  await enter(page, base, tier)
  await page.evaluate(() => window.__museum.store.getState().setTimeOfDay('midday'))
  await page.addStyleTag({ content: 'body *{visibility:hidden!important}canvas{visibility:visible!important}' })
  await sleep(8000)
  const MODES = (await page.evaluate(() => !!window.__museum.culling)) ? ['lists', 'rooms', 'clipped'] : ['before']
  // from High up the picture reaches the screen through the composer
  const direct = MODES.length > 1 && (tier === 'low' || tier === 'medium')
  const look = async (mode) => {
    await page.evaluate((m) => { if (window.__museum.culling) window.__museum.culling.mode = m }, mode)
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
  // One and the same moment three times, inside one frame: whole rooms, clipped, whole rooms. No cloud, leaf or cloth has
  // moved in between; what the two whole ones do not agree on (a noise in the picture) does not count.
  const compare = () => page.evaluate(() => new Promise((done) => {
    const { gl, culling } = window.__museum, own = gl.render, ctx = gl.getContext()
    gl.render = function (scene, camera) {
      if (gl.getRenderTarget() !== null || !scene.isScene || !camera.isPerspectiveCamera || gl.xr.isPresenting) return own.call(gl, scene, camera)
      delete gl.render
      if (gl.render !== own) gl.render = own
      const was = culling.mode, w = ctx.drawingBufferWidth, h = ctx.drawingBufferHeight, list = culling.hidden, push = list.push
      let held = 0
      const draw = (mode) => {
        culling.mode = mode
        held = 0
        list.push = function (...a) { held += a.length; return push.apply(this, a) }
        own.call(gl, scene, camera)
        delete list.push
        const p = new Uint8Array(w * h * 4)
        ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, p)
        return { p, held }
      }
      const a = draw('rooms'), b = draw('clipped'), c = draw('rooms')
      culling.mode = was
      const far = (p, q, i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24
      let lost = 0, noise = 0, drawn = 0, x0 = w, x1 = 0, y0 = h, y1 = 0
      for (let i = 0; i < a.p.length; i += 4) {
        if (a.p[i] + a.p[i + 1] + a.p[i + 2] > 0) drawn++
        if (far(a.p, c.p, i)) { noise++; continue }
        if (!far(a.p, b.p, i)) continue
        lost++
        const x = (i / 4) % w, y = h - 1 - Math.floor(i / 4 / w)
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      }
      const text = (p) => { let s = ''; for (let i = 0; i < p.length; i += 32768) s += String.fromCharCode(...p.subarray(i, i + 32768)); return btoa(s) }
      done({ lost, noise, drawn, held: b.held, w, h, where: lost ? [x0, y0, x1, y1] : [], rooms: text(a.p), clipped: text(b.p) })
    }
  }))
  let wrong = 0
  for (const [id, at] of Object.entries(places)) {
    await page.evaluate((v) => window.__museum.teleport(...v), at)
    await look('clipped')
    await sleep(2000)
    const said = { lists: [], rooms: [], clipped: [] }
    for (let round = 0; round < +rounds; round++) for (const mode of MODES) { await look(mode); said[mode].push(await cost()) }
    if (+rounds) for (const m of MODES) console.log(`${tier} ${id} ${m}: ${middle(said[m].map((s) => s.ms)).toFixed(1)} ms (${said[m].map((s) => s.ms.toFixed(1)).join(' ')}), ${said[m].at(-1).calls} calls, ${said[m].at(-1).triangles} triangles, ${said[m].at(-1).programs} programs${said[m].some((s) => s.dead) ? ', WRONG: context lost' : ''}`)
    if (!direct) continue
    await look('clipped')
    // the boxes of what has just come into view are measured a few in each frame
    await page.evaluate(async () => { for (let k = 0; k < 20; k++) await new Promise(requestAnimationFrame) })
    const r = await compare()
    const good = !r.lost && r.held > 0 && r.drawn > r.w * r.h * 0.5
    for (const m of ['rooms', 'clipped']) await sharp(Buffer.from(r[m], 'base64'), { raw: { width: r.w, height: r.h, channels: 4 } }).flip().removeAlpha().png().toFile(path.join(out, `${id}-${m}.png`))
    if (!good) wrong++
    console.log(`${tier} ${id} ${good ? 'right' : 'WRONG'}: ${r.lost} points missing of ${r.w * r.h}${r.lost ? ` within ${r.where}` : ''}, ${r.noise} unsteady, ${r.held} things held back${r.held ? '' : ' (nothing tried)'}`)
  }
  console.log(`${tier} DONE: ${Object.keys(places).length} places, ${direct ? `${wrong} wrong` : 'timed only'}`)
} finally {
  await browser.close()
}
