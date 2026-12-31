/**
 * Does the picture last? One visit after another to each address, `seconds` long after the door, from room to room; whether the browser takes the
 * graphics away meanwhile (Chrome ends its graphics process, and then shows no 3D on that page again).
 *   node scripts/look/stay.mjs <tier> <seconds> <visits> <base> [<base of today's museum>]
 */
import { open, sleep } from './browser.mjs'

const [tier = 'high', seconds = '90', visits = '2', ...bases] = process.argv.slice(2)
const ROOMS = [[0, 18.6, 0, 0], [0, 5, 0, 0], [-6, -8, 270, 0], [6, -8, 90, 0], [0, -26, 0, 0], [-20, -14, 270, 0], [-13, 9, 270, 0], [15, 10, 90, 0], [20.6, -17, 0, 0]]
const lost = bases.map(() => 0)
for (let round = 1; round <= Number(visits); round++) {
  for (const [k, base] of bases.entries()) {
    const browser = await open(['--mute-audio', '--enable-logging=stderr'])
    const said = []
    browser.process()?.stderr?.on('data', (d) => String(d).split('\n').forEach((l) => /GPU process|context.?lost|unrecoverable/i.test(l) && said.push(l.slice(0, 160))))
    let gone = null
    try {
      const page = await browser.newPage()
      page.on('pageerror', (e) => console.log('page error', e.message))
      await page.evaluateOnNewDocument(() => addEventListener('webglcontextlost', () => (window.__lost ??= performance.now()), true))
      await page.goto(`${base}/gallery?noarrival&static&noanalytics&quality=${tier}&autostart`, { waitUntil: 'domcontentloaded', timeout: 240000 })
      await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered', { timeout: 300000, polling: 100 })
      const door = await page.evaluate(() => performance.now())
      for (let s = 0; s < Number(seconds) && gone === null; s += 5) {
        if (s >= 40) await page.evaluate((v) => window.__museum.teleport(...v), ROOMS[(s / 5) % ROOMS.length])
        await sleep(5000)
        gone = await page.evaluate(() => window.__lost ?? (window.__museum.gl?.getContext().isContextLost() ? performance.now() : null))
      }
      if (gone !== null) lost[k]++
      console.log(`visit ${round} to ${base}: "Enter" after ${(door / 1000).toFixed(1)} s, ${gone === null ? `the picture lasted ${seconds} s` : `THE GRAPHICS WERE LOST ${((gone - door) / 1000).toFixed(1)} s after the door`}`)
    } catch (e) {
      lost[k]++
      console.log(`visit ${round} to ${base}: broke off, ${e.message}`)
    } finally {
      for (const l of new Set(said)) console.log(`   ${l}`)
      await browser.close()
    }
  }
}
const worse = lost.length > 1 ? lost[0] > lost[1] : lost[0] > 0
console.log(`${worse ? 'WRONG' : 'ok   '} graphics lost in ${bases.map((b, k) => `${lost[k]} of ${visits} visits to ${b}`).join(', ')}`)
process.exit(worse ? 1 : 0)
