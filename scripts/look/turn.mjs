/**
 * Does the picture stand still when the visitor does, and stay calm when they turn or turn a work?
 *   node scripts/look/turn.mjs <base> <outDir> [tier] [name]
 * `still`: pixels that change while nothing moves. `flicker`: pixels that jump back or forth while the view turns by
 * a tenth of a pixel at a time; a smooth edge or a texture changes evenly then, a stepped or grainy one jumps.
 * Films, sky and sway are stopped (?vr=1), so anything that changes is a fault. Compare two builds.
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
const WORKS = ['object:gd-team-ganesha-object', 'block-01']

/** Share (%) of pixels whose colour differs by more than `by` (sum of the three channels). */
function changed(a, b, by) {
  let n = 0
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > by) n++
  return (n * 300) / a.length
}

/**
 * Pixels that leave the straight line through the frames before and after: how many by more than `by` (%), and how strongly
 * all of them together (mean square, so that one big jump weighs more than four small ones of a well smoothed edge).
 */
function jumps(a, b, c, by, heat) {
  let n = 0
  let power = 0
  for (let i = 0; i < a.length; i += 3) {
    const bend = (k) => Math.abs(a[i + k] - 2 * b[i + k] + c[i + k])
    const sum = bend(0) + bend(1) + bend(2)
    power += sum * sum
    if (sum > by) {
      n++
      heat[i / 3] = Math.min(255, heat[i / 3] + 60)
    }
  }
  return { share: (n * 300) / a.length, power: (power * 3) / a.length }
}

/** Takes `steps` small steps and says how much flickers on the way, and that the picture did move. */
async function flicker(grab, steps, step, file) {
  const f = [await grab()]
  let share = 0
  let power = 0
  const heat = Buffer.alloc(f[0].length / 3)
  for (let k = 1; k <= steps; k++) {
    await step(k)
    f.push(await grab())
    if (k < 2) continue
    const j = jumps(f[k - 2], f[k - 1], f[k], 45, heat)
    share += j.share / (steps - 1)
    power += j.power / (steps - 1)
  }
  const width = 1920
  await sharp(heat, { raw: { width, height: heat.length / width, channels: 1 } }).png().toFile(path.join(out, `${name}-${tier}-${file}-flicker.png`))
  return { share, power, moved: changed(f[0], f[steps], 9) }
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
  const report = (what, still, fl, f) =>
    console.log(`${name} ${tier} ${what}: still ${still.toFixed(3)} %, flicker ${fl.share.toFixed(3)} % strength ${fl.power.toFixed(1)} (${fl.moved.toFixed(1)} % moved), ${f.mid.toFixed(1)} ms a frame (95 % under ${f.slow.toFixed(1)}), drawn ${f.size}`)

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
    const fl = await flicker(grab, 10, (k) =>
      page.evaluate(
        async (v, k) => {
          window.__museum.teleport(v[0], v[1], v[2] + k * 0.0068, v[3])
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
        },
        v,
        k,
      ),
      id,
    )
    report(id, still, fl, f)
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
    const fl = await flicker(grab, 10, async (k) => {
      await page.mouse.move(box.x + k * 0.04, box.y)
      await sleep(600)
    }, id.replace(':', '-'))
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
    report(`turning ${id}`, still, fl, f)
    await page.evaluate(() => window.__museum.store.getState().inspect(null))
    await sleep(800)
  }
} finally {
  await browser.close()
}
