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
  // what the service worker fetches does not pass the door below: it takes over while the files are asked for, and brought these models after all
  if (!process.env.WITH_WORKER) await page.evaluateOnNewDocument(() => { if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {}) })
  const asked = new Set()
  page.on('request', (r) => {
    const m = /\/models\/team\/([\w-]+)\.glb/.exec(r.url())
    if (!m) return r.continue()
    asked.add(m[1])
    return r.respond({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: 'no' })
  })
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&autostart&quality=low`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered', { timeout: 400000, polling: 250 })
  const works = await page.evaluate(() => {
    const out = []
    window.__museum.scene.traverse((o) => { if (/^object-gd-team-.*-object$/.test(o.name)) {
      let shapes = 0
      o.traverse((m) => { if (m.isMesh && m.material.visible !== false) shapes++ })
      out.push({ id: o.name.slice(7), x: o.position.x, y: o.position.y, z: o.position.z, shapes })
    } })
    return out
  })
  const slug = (w) => /^gd-team-(.*)-object$/.exec(w.id)[1]
  console.log(`   refused: ${[...asked].join(', ')}; service worker: ${await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? 'none')}`)
  ok(works.length === 6 && works.every((w) => asked.has(slug(w))), `the models of all ${works.length} works of Gallery D were asked for and refused${works.filter((w) => !asked.has(slug(w))).map((w) => `, not ${slug(w)}`).join('')}`)
  ok(works.every((w) => !w.shapes), `nothing stands in their places${works.filter((w) => w.shapes).map((w) => `, but ${w.shapes} shapes at ${slug(w)}`).join('')}`)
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
