/** A work whose model cannot be had at all: its case is empty, and a click on it still opens its panel with its words.  node scripts/look/lost-work.mjs <base> */
import { open, sleep } from './browser.mjs'
import { blind } from './store-blind.mjs'

const base = process.argv[2]
const browser = await open(['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
let bad = 0
const ok = (is, what) => { if (!is) bad++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`) }
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 600 })
  await page.evaluateOnNewDocument(blind)
  await page.setRequestInterception(true)
  let lost = 0
  page.on('request', (r) => (/\/models\/team\//.test(r.url()) ? (lost++, r.respond({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: 'no' })) : r.continue()))
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&autostart&quality=low`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered', { timeout: 400000, polling: 250 })
  const works = await page.evaluate(() => {
    const out = []
    window.__museum.scene.traverse((o) => { if (/^object-gd-team-.*-object$/.test(o.name)) out.push({ id: o.name.slice(7), x: o.position.x, y: o.position.y, z: o.position.z }) })
    return out
  })
  ok(works.length > 0 && lost >= works.length, `${works.length} works of Gallery D, none of whose models can be had`)
  for (const w of works) {
    // a step to the east of it, looking down at it
    await page.evaluate((w) => window.__museum.teleport(w.x + 1.5, w.z, 270, -20), w)
    await sleep(2500)
    let chosen = null
    for (const y of [0.45, 0.5, 0.4, 0.55, 0.35, 0.6, 0.3]) {
      await page.mouse.click(400, 600 * y)
      await sleep(400)
      chosen = await page.evaluate(() => window.__museum.store.getState().selection)
      if (chosen) break
    }
    const words = await page.evaluate(() => document.querySelector('.ui-info')?.textContent?.length ?? 0)
    ok(chosen?.id === w.id && words > 100, `${w.id}: a click opens its panel (${chosen?.id ?? 'nothing'}, ${words} letters)`)
    await page.evaluate(() => window.__museum.store.getState().select(null))
    await sleep(400)
  }
} finally {
  await browser.close()
}
process.exit(bad ? 1 : 0)
