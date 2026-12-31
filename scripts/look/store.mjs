/**
 * The museum opens whole, whatever becomes of its store: a first visit on which the store answers, or (refuse|hang|missing|cut, see
 * slow.mjs) does not. Every picture and model is there, the films play, and a second visit asks for nothing large again.
 *   node scripts/look/store.mjs <base> <answers|refuse|hang|missing|cut>          SOFT=1: without a graphics chip, and nothing is drawn
 */
import { open, sleep } from './browser.mjs'
import { slow } from './slow.mjs'
import { blind } from './store-blind.mjs'

const [base = 'http://localhost:3202', how = 'answers'] = process.argv.slice(2)
let wrong = 0
const check = (ok, text) => {
  console.log(ok ? 'ok   ' : 'WRONG', text)
  if (!ok) wrong++
}
const door = await slow('0', base, how === 'answers' ? '' : how)
const browser = await open([...door.args, '--mute-audio', '--no-sandbox', ...(process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])])
const count = (l, re) => l.filter((u) => re.test(u)).length
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 640, height: 360 })
  const said = []
  page.on('console', (m) => /image failed to load|Could not load/.test(m.text()) && said.push(m.text()))
  page.on('pageerror', (e) => said.push(e.message))
  if (process.env.SOFT) await page.evaluateOnNewDocument(blind)
  await page.evaluateOnNewDocument(() => {
    window.__films = []
    const make = document.createElement.bind(document)
    document.createElement = (n, ...o) => {
      const e = make(n, ...o)
      if (n === 'video') window.__films.push(e)
      return e
    }
  })
  const visit = async () => {
    const t = Date.now()
    await page.goto(`${base}/gallery?static&noanalytics&noarrival&quality=low&lang=ta`, { waitUntil: 'domcontentloaded', timeout: 240000 })
    await page.waitForFunction(() => (window.__museum?.store.getState().phase ?? 'loading') !== 'loading', { timeout: 400000, polling: 250 })
    return (Date.now() - t) / 1000
  }
  console.log(`the door opens after ${(await visit()).toFixed(1)} s; asked: store ${door.asked.store.length}, site ${door.asked.site.length}`)
  const works = /^\/artworks\/.*\.1024\.webp/
  const models = /^\/models\/.*\.glb/
  check(!said.length, `nothing is said to be missing ${said.slice(0, 3).join(' | ')}`)
  const tongue = await page.evaluate(() => document.documentElement.lang)
  check(/^ta/.test(tongue), `the page speaks Tamil (${tongue})`)
  if (how === 'answers') {
    check(count(door.asked.store, works) > 40 && count(door.asked.store, models) > 10, `${count(door.asked.store, works)} pictures and ${count(door.asked.store, models)} models came from the store`)
    check(!count(door.asked.site, works) && !count(door.asked.site, models), 'and none of them from the site')
  } else {
    // the door opens after 40 seconds at the latest; what is still on its way comes behind it
    for (let k = 0; k < 60 && !(count(door.asked.site, works) > 40 && count(door.asked.site, models) > 10); k++) await sleep(1000)
    check(count(door.asked.site, works) > 40 && count(door.asked.site, models) > 10, `${count(door.asked.site, works)} pictures and ${count(door.asked.site, models)} models came from the site`)
    if (how === 'missing') check(count(door.asked.store, works) > 40, 'a file that is not there keeps nobody from asking for the next')
  }
  const films = await page.evaluate(async () => {
    // an element without a film only has its program made ready (effects/Precompile.tsx, filmSheet)
    const l = [...new Map(window.__films.filter((f) => f.src).map((f) => [f.src, f])).values()]
    return Promise.all(l.map(async (f) => {
      f.muted = true
      f.play().catch(() => {})
      for (let k = 0; k < 100 && !(f.currentTime > 0.3); k++) {
        // the museum pauses the films of rooms one is not in
        if (f.paused) f.play().catch(() => {})
        await new Promise((ok) => setTimeout(ok, 200))
      }
      const plays = f.currentTime > 0.3
      f.currentTime = f.duration * 0.8
      await new Promise((ok) => { f.onseeked = ok; setTimeout(ok, 15000) })
      const jumped = f.currentTime > f.duration * 0.7 && f.readyState >= 2
      f.pause()
      return { src: f.src, plays, jumped }
    }))
  })
  for (const f of films) check(f.plays && f.jumped && f.src.includes('/hand-block/') === (how === 'answers'), `film ${f.src}: ${f.plays ? 'plays' : 'does not play'}, ${f.jumped ? 'jumps' : 'does not jump'}`)
  check(films.length >= 4, `${films.length} films`)
  await sleep(2000)
  console.log('the worker:', JSON.stringify(await page.evaluate(async () => ({ at: navigator.serviceWorker.controller?.scriptURL ?? null, all: (await navigator.serviceWorker.getRegistrations()).map((r) => [r.active?.state, r.waiting?.state, r.installing?.state]), stores: await caches.keys(), ready: document.readyState }))))
  // Counted after the second visit, not the first. On a first visit the worker is registered when the page has loaded, and by then the
  // files may have been asked for: whether it sees them is a matter of moments. The browser's own store keeps them all the same, for a
  // year, and on the second visit they pass the worker, which is there from the start. The third visit then asks for nothing.
  await visit()
  await sleep(1000)
  const copies = await page.evaluate(async () => {
    const all = []
    for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) all.push(new URL(r.url).pathname)
    return all.filter((p) => /^\/(artworks|models)\//.test(p))
  })
  check(copies.length > 60 && new Set(copies).size === copies.length, `${copies.length} large files are kept for the next visit, each once`)
  const before = { store: door.asked.store.length, site: door.asked.site.length }
  console.log(`the third visit's door opens after ${(await visit()).toFixed(1)} s`)
  // a store that failed is tried again on the next visit; what the site sent is kept
  const again = (how === 'answers' ? ['store', 'site'] : ['site']).flatMap((h) => door.asked[h].slice(before[h]).filter((u) => works.test(u) || models.test(u)).map((u) => `${h}: ${u}`))
  check(!again.length, `the third visit asks for ${again.length} pictures and models again ${again.slice(0, 3).join(' ')}`)
} finally {
  await browser.close()
  door.close()
}
process.exitCode = wrong ? 1 : 0
