/**
 * Looks through every doorway from both sides, and says what a frame costs there and how long the longest frame is while
 * one walks through for the first time. Pictures go to <outDir>.
 *   npx tsx scripts/look/doors.mjs <base> <outDir> [tier] [name]
 */
import fs from 'node:fs'
import path from 'node:path'
import { DOORS } from '../../src/museum/config/doors.ts'
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', out = 'out', tier = 'medium', name = 'here'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const heading = (dx, dz) => (Math.atan2(dx, -dz) * 180) / Math.PI
const places = {}
for (const d of DOORS)
  for (const side of [1, -1]) {
    // across the wall, and along it
    const nx = d.uz * side, nz = d.ux * side, id = `${d.rooms.at(-1)}-${side > 0 ? 'a' : 'b'}`
    for (const [far, along] of [[1.8, 0], [2.2, 1.1], [2.2, -1.1], [4, 0]]) {
      const x = d.x + nx * far + d.ux * along, z = d.z + nz * far + d.uz * along
      places[`${id}-${far}-${along}`] = [x, z, heading(d.x - x, d.z - z), 0]
    }
  }
// the middle rooms from Gallery D, and the title on the wall of the entrance hall
Object.assign(places, { 'middle-from-d': [-14, -12, 85, 0], 'title-far': [4, 15.5, 8, 8], 'title-near': [6, 11.6, 0, 14] })
for (const hour of ['morning', 'golden', 'dusk', 'night']) places[`title-far@${hour}`] = places['title-far']
const browser = await open(['--disable-gpu-vsync', '--disable-frame-rate-limit'])
try {
  let page = await browser.newPage()
  await enter(page, base, tier, '&vr=1')
  await page.evaluate(() => window.__museum.store.getState().setTimeOfDay('midday'))
  await sleep(6000)
  // the first walk through each doorway, there and back
  for (const d of DOORS)
    for (const side of [1, -1]) {
      const x = d.x + d.uz * side * 4, z = d.z + d.ux * side * 4
      await page.evaluate((v) => window.__museum.teleport(...v), [x, z, heading(d.x - x, d.z - z), 0])
      await sleep(1500)
      const gaps = await page.evaluate(async ([ax, az, bx, bz]) => {
        const v = window.__museum.visitor, list = [], start = performance.now()
        let last = start
        for (;;) {
          await new Promise(requestAnimationFrame)
          const now = performance.now(), k = Math.min(1, (now - start) / 4000)
          list.push(now - last)
          last = now
          v.x = ax + (bx - ax) * k
          v.z = az + (bz - az) * k
          if (k === 1) break
        }
        return list.sort((a, b) => b - a)
      }, [x, z, 2 * d.x - x, 2 * d.z - z])
      console.log(`walk ${tier} ${name} ${d.rooms.at(-1)} ${side > 0 ? 'a' : 'b'}: longest frames ${gaps.slice(0, 3).map((g) => g.toFixed(0)).join(' ')} ms, middle ${gaps[gaps.length >> 1].toFixed(1)}`)
    }
  await page.addStyleTag({ content: 'body *{visibility:hidden!important}canvas{visibility:visible!important}' })
  for (const [id, at] of Object.entries(places)) {
    await page.evaluate((hour) => window.__museum.store.getState().setTimeOfDay(hour), id.split('@')[1] ?? 'midday')
    await page.evaluate((v) => window.__museum.teleport(...v), at)
    await sleep(id.includes('@') ? 6000 : 2500)
    const cost = await page.evaluate(async () => {
      const gl = window.__museum.gl, gaps = []
      gl.info.autoReset = false
      gl.info.reset()
      let last = performance.now()
      for (let k = 0; k < 60; k++) {
        await new Promise(requestAnimationFrame)
        const now = performance.now()
        gaps.push(now - last)
        last = now
      }
      const said = { calls: Math.round(gl.info.render.calls / 60), triangles: Math.round(gl.info.render.triangles / 60) }
      gl.info.autoReset = true
      return { ...said, ms: gaps.sort((a, b) => a - b)[30] }
    })
    console.log(`view ${tier} ${name} ${id}: ${cost.calls} calls, ${cost.triangles} triangles, ${cost.ms.toFixed(1)} ms`)
    await page.screenshot({ path: path.join(out, `${id}-${name}.jpg`), type: 'jpeg', quality: 85 })
  }
} finally {
  await browser.close()
}
