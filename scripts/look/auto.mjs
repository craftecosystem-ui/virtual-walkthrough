/**
 * Is a picked quality level left alone, and does Auto change the picture's size once instead of creeping?
 * The page is slowed down on purpose, far below the best it has shown: that is what Auto goes by.
 *   node scripts/look/auto.mjs <base>
 */
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000'] = process.argv.slice(2)
let wrong = 0
const check = (ok, text) => {
  console.log(ok ? 'ok   ' : 'WRONG', text)
  if (!ok) wrong++
}
const browser = await open()
try {
  const page = await browser.newPage()
  const asked = []
  page.on('request', (r) => asked.push(new URL(r.url()).pathname))
  await enter(page, base, 'auto')
  const now = () =>
    page.evaluate(() => {
      const s = window.__museum.store.getState()
      return { width: window.__museum.gl.domElement.width, tier: s.tier, quality: s.quality }
    })
  const slow = (on) =>
    page.evaluate((on) => {
      window.slow = on
      if (!on || window.slowed) return
      window.slowed = true
      const burn = () => {
        const until = performance.now() + (window.slow ? 300 : 0)
        while (performance.now() < until);
        requestAnimationFrame(burn)
      }
      burn()
    }, on)
  /** The sizes seen within `s` seconds, or up to the first change. */
  const watch = async (s, first) => {
    const seen = [await now()]
    for (let k = 0; k < s * 5; k++) {
      await sleep(200)
      const n = await now()
      const l = seen.at(-1)
      if (n.width !== l.width || n.tier !== l.tier) {
        seen.push(n)
        if (first) break
      }
    }
    return seen
  }
  const text = (seen) => seen.map((n) => `${n.tier} ${n.width}`).join(' > ')

  // Auto begins to judge five seconds after the visitor is in, and needs to see the page at its normal pace first
  await sleep(12000)
  const start = await now()
  const full = start.width
  await slow(true)
  const drop = await watch(45, true)
  await slow(false)
  console.log(`Auto on a slow page: ${text(drop)}`)
  const dropped = drop.at(-1)
  if (dropped.width < full && dropped.tier === start.tier) {
    await page.evaluate(() => window.__museum.store.getState().inspect('block-01'))
    await sleep(1500)
    check((await now()).width === full, 'Auto: full size while a work is examined')
    await page.evaluate(() => window.__museum.store.getState().inspect(null))
    await sleep(1500)
  }
  const auto = await now()
  await page.evaluate((t) => window.__museum.store.getState().setQuality(t), auto.tier)
  await sleep(1500)
  await slow(true)
  const pinned = await watch(25)
  check(pinned.length === 1 && pinned[0].quality === auto.tier, `picked ${auto.tier} on a slow page stays as it is: ${text(pinned)}`)
  check(pinned.at(-1).width >= (auto.tier === start.tier ? full : 1536), 'picked: full size')
  await slow(false)

  await page.evaluate(() => window.__museum.store.getState().setQuality('medium'))
  await page.waitForFunction(() => window.__museum.store.getState().sceneCompiled, { timeout: 120000 })
  asked.length = 0
  await page.evaluate(() => window.__museum.teleport(-7.2, -4.5, 270, 2))
  await sleep(5000)
  const originals = asked.filter((u) => /^\/artworks\/[^/]+\.jpg$/.test(u))
  check(originals.length > 0, `Medium: near a cloth its original is fetched: ${originals.join(', ')}`)
} finally {
  await browser.close()
}
process.exitCode = wrong ? 1 : 0
