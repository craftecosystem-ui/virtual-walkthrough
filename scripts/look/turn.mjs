/**
 * Does the picture stand still when the visitor does, and stay calm when they turn or turn a work?
 *   node scripts/look/turn.mjs <base> <outDir> [tier] [name]
 * `still`: pixels that change while nothing moves. `shimmer`: pixels that jump when the view turns by half a
 * pixel. Films, sky and sway are stopped (?vr=1), so anything that changes is a fault. Compare two builds.
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', out = 'out', tier = 'medium', name = 'here'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
/** x, z, compass heading, pitch */
const VIEWS = {
  atrium: [0, 19.4, 0, 7],
  'atrium-floor': [0, 18.6, 0, -28],
  'gallery-a': [-7.2, -4.5, 270, 2],
  'gallery-d': [-25.8, -16.2, 270, 4],
  workshop: [11.6, 14.3, 95, -4],
  courtyard: [20.6, -4.5, 0, 4],
}
const WORKS = ['object:gd-team-ganesha', 'block-01']

/** Share (%) of pixels whose colour differs by more than `by` (sum of the three channels). */
function changed(a, b, by) {
  let n = 0
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > by) n++
  return (n * 300) / a.length
}

const browser = await open()
try {
  const page = await browser.newPage()
  await enter(page, base, tier, '&vr=1')
  await page.addStyleTag({ content: '*{visibility:hidden!important}canvas{visibility:visible!important}' })
  await page.evaluate(() => window.__museum.store.getState().setA11y({ reducedMotion: true }))
  await sleep(6000)
  const grab = async (file) => {
    const png = await page.screenshot({ type: 'png' })
    if (file) await sharp(png).jpeg({ quality: 92 }).toFile(path.join(out, `${name}-${tier}-${file}.jpg`))
    return sharp(png).removeAlpha().raw().toBuffer()
  }
  const report = (what, still, shimmer, f) =>
    console.log(`${name} ${tier} ${what}: still ${still.toFixed(3)} %, shimmer ${shimmer.toFixed(2)} %, ${f.mid.toFixed(1)} ms a frame (95 % under ${f.slow.toFixed(1)}), drawn ${f.size}`)

  for (const [id, v] of Object.entries(VIEWS)) {
    await page.evaluate((v) => window.__museum.teleport(...v), v)
    await sleep(5000)
    const f = await page.evaluate(async (v) => {
      const gaps = []
      let last = performance.now()
      for (let k = 0; k < 90; k++) {
        await new Promise(requestAnimationFrame)
        const n = performance.now()
        gaps.push(n - last)
        last = n
        window.__museum.teleport(v[0], v[1], v[2] + k * 0.25, v[3])
      }
      window.__museum.teleport(...v)
      gaps.sort((a, b) => a - b)
      const c = window.__museum.gl.domElement
      return { mid: gaps[45], slow: gaps[85], size: `${c.width} x ${c.height}` }
    }, v)
    await sleep(2500)
    let was = await grab(id)
    let still = 0
    for (let k = 0; k < 5; k++) {
      const now = await grab()
      still += changed(now, was, 9) / 5
      was = now
    }
    let shimmer = 0
    for (let k = 1; k <= 8; k++) {
      await page.evaluate(
        async (v, k) => {
          window.__museum.teleport(v[0], v[1], v[2] + k * 0.034, v[3])
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
        },
        v,
        k,
      )
      const now = await grab()
      shimmer += changed(now, was, 60) / 8
      was = now
    }
    report(id, still, shimmer, f)
  }

  for (const id of WORKS) {
    await page.evaluate((id) => window.__museum.store.getState().inspect(id), id)
    await sleep(5000)
    const box = await page.evaluate(() => {
      const c = document.querySelector('.inspect-canvas canvas')
      const r = c.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: `${c.width} x ${c.height}` }
    })
    let was = await grab(id.replace(':', '-'))
    let still = 0
    for (let k = 0; k < 4; k++) {
      const now = await grab()
      still += changed(now, was, 9) / 4
      was = now
    }
    await page.mouse.move(box.x, box.y)
    await page.mouse.down()
    let shimmer = 0
    for (let k = 1; k <= 8; k++) {
      await page.mouse.move(box.x + k, box.y)
      await sleep(600)
      const now = await grab()
      shimmer += changed(now, was, 60) / 8
      was = now
    }
    const f = await page.evaluate(async (box) => {
      const c = document.querySelector('.inspect-canvas canvas')
      const gaps = []
      let last = performance.now()
      for (let k = 0; k < 90; k++) {
        await new Promise(requestAnimationFrame)
        const n = performance.now()
        gaps.push(n - last)
        last = n
        c.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: box.x + 8 + k * 2, clientY: box.y }))
      }
      gaps.sort((a, b) => a - b)
      return { mid: gaps[45], slow: gaps[85], size: box.size }
    }, box)
    await page.mouse.up()
    report(`turning ${id}`, still, shimmer, f)
    await page.evaluate(() => window.__museum.store.getState().inspect(null))
    await sleep(800)
  }
} finally {
  await browser.close()
}
