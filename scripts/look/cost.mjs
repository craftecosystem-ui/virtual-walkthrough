/**
 * What a frame costs in two builds. They take turns, so a machine that slows down slows down both, and the frame limit is
 * off: with it a light picture falls into a slow, even beat (15 a second on a runner) and seems dearer than a heavy one.
 *   node scripts/look/cost.mjs <baseA> <baseB> [tier] [rounds]
 */
import { enter, open, sleep } from './browser.mjs'

const [a = 'http://localhost:3201', b = 'http://localhost:3202', tier = 'medium', rounds = '3'] = process.argv.slice(2)
const VIEWS = { atrium: [0, 19.4, 0, 7], workshop: [11.6, 14.3, 95, -4] }
const times = {}
for (let r = 0; r < Number(rounds); r++)
  for (const [name, base] of [['before', a], ['after', b]]) {
    const browser = await open(['--disable-gpu-vsync', '--disable-frame-rate-limit'])
    try {
      const page = await browser.newPage()
      await enter(page, base, tier, '&vr=1')
      const time = async (id) => {
        const ms = await page.evaluate(async () => {
          const gaps = []
          let last = performance.now()
          for (let k = 0; k < 150; k++) {
            await new Promise(requestAnimationFrame)
            const n = performance.now()
            gaps.push(n - last)
            last = n
          }
          gaps.sort((x, y) => x - y)
          return gaps[75]
        })
        ;((times[id] ??= { before: [], after: [] })[name]).push(ms)
      }
      for (const [id, v] of Object.entries(VIEWS)) {
        await page.evaluate((v) => window.__museum.teleport(...v), v)
        await sleep(4000)
        await time(id)
      }
      await page.evaluate(() => window.__museum.store.getState().inspect('object:gd-team-ganesha-object'))
      await sleep(4000)
      await time('viewer')
    } finally {
      await browser.close()
    }
  }
const say = (l) => l.map((n) => n.toFixed(1)).join(' / ')
for (const [id, t] of Object.entries(times)) console.log(`${tier} ${id}: ms a frame before ${say(t.before)}, after ${say(t.after)}`)
