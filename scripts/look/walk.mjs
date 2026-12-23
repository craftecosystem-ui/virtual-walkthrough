/**
 * Clicks the floor as a visitor does: in every room it leads there, round what stands in between, with a ring and ripples.
 * Also a second click on the way, and two fingers on a work in the 3D viewer.
 *   node scripts/look/walk.mjs <base> <outDir>
 */
import fs from 'node:fs'
import path from 'node:path'
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', out = 'out'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
let wrong = 0
const check = (ok, text) => {
  console.log(ok ? 'ok   ' : 'WRONG', text)
  if (!ok) wrong++
}
/** x, z, compass heading, pitch: open floor in the lower half of the picture */
const ROOMS = {
  atrium: [0, 18.6, 0, -22],
  reception: [0, 6.8, 0, -22],
  'gallery-a': [-5.2, -3, 0, -22],
  'gallery-d': [-14, -10, 270, -22],
  theatre: [-12, 9.1, 270, -22],
  workshop: [11.6, 14.3, 95, -22],
  courtyard: [20.6, -4.5, 0, -22],
  shop: [6.6, 4.2, 90, -30],
}
const browser = await open()
try {
  const page = await browser.newPage()
  await enter(page, base, 'medium')
  await sleep(4000)
  const where = () =>
    page.evaluate(() => {
      const v = window.__museum.visitor
      return { x: v.x, z: v.z, goal: v.walkTarget && { x: v.walkTarget.x, z: v.walkTarget.z, bends: v.walkTarget.via?.length ?? 0 } }
    })
  const arrive = async (goal) => {
    for (let k = 0; k < 120; k++) {
      await sleep(250)
      const w = await where()
      if (!w.goal) return Math.hypot(w.x - goal.x, w.z - goal.z)
    }
    return Infinity
  }
  for (const [id, v] of Object.entries(ROOMS)) {
    await page.evaluate((v) => {
      window.__museum.store.getState().select(null)
      window.__museum.teleport(...v)
    }, v)
    await sleep(900)
    await page.mouse.move(768, 470)
    await sleep(400)
    await page.mouse.click(768, 470)
    await sleep(250)
    const w = await where()
    if (id === 'atrium') await page.screenshot({ path: path.join(out, 'ripple.png') })
    if (!w.goal) {
      const s = await page.evaluate(() => {
        const s = window.__museum.store.getState()
        return JSON.stringify({ phase: s.phase, selection: s.selection, inspecting: s.inspecting, over: document.elementFromPoint(768, 470)?.className ?? null })
      })
      check(false, `${id}: a click on the floor does nothing ${s}`)
      await page.screenshot({ path: path.join(out, `stuck-${id}.png`) })
      await enter(page, base, 'medium')
      continue
    }
    const off = await arrive(w.goal)
    check(off < 0.1, `${id}: walks to the click, ${off.toFixed(2)} m off`)
  }
  // a second click on the way takes over, also when it is farther off than the first
  await page.evaluate(() => window.__museum.teleport(0, 18.6, 0, -22))
  await sleep(500)
  await page.mouse.click(768, 600)
  await sleep(600)
  await page.mouse.click(768, 380)
  await sleep(200)
  const second = await where()
  const off = second.goal ? await arrive(second.goal) : Infinity
  check(off < 0.1, `second click: ${off.toFixed(2)} m off`)

  // over a bench in the atrium to the floor behind it: the way leads round
  await page.evaluate(() => window.__museum.teleport(-5.6, 14, 0, -24.6))
  await sleep(500)
  await page.mouse.click(768, 365)
  await sleep(200)
  const round = await where()
  const past = round.goal ? await arrive(round.goal) : Infinity
  check(past < 0.1 && round.goal?.bends > 0 && round.goal.z < 12, `round a bench: ${round.goal?.bends} bends, ${past.toFixed(2)} m off`)

  await page.evaluate(() => window.__museum.store.getState().inspect('object:gd-team-ganesha-object'))
  await sleep(4000)
  await page.addStyleTag({ content: '.inspect-toolbar,.inspect-hint{visibility:hidden}' })
  const cdp = await page.createCDPSession()
  const touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 560 - d, y: 365, id: 1 }, { x: 560 + d, y: 365, id: 2 }] })
  await page.screenshot({ path: path.join(out, 'pinch-before.png') })
  await touch('touchStart', 60)
  for (let d = 65; d <= 160; d += 5) {
    await touch('touchMove', d)
    await sleep(16)
  }
  await touch('touchEnd', 0)
  await sleep(800)
  await page.screenshot({ path: path.join(out, 'pinch-after.png') })
} finally {
  await browser.close()
}
process.exitCode = wrong ? 1 : 0
