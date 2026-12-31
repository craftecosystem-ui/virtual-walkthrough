/**
 * One first visit on the line of line.sh: "Enter", the last file, the bytes, and what was asked for twice. EARLY=1 presses "Enter without
 * waiting", goes to Gallery D at once and looks at its cases while its works still come: empty, and never something else in a work's place.
 * GO=<number of a room on the map, in the order of config/layout.ts> presses "Enter" and goes there by the map at once; GO=now-<number> then
 * chooses not to wait; GO=walk walks ahead with the keys. Wherever the visitor stood on the way in, the same things have to be drawn there as
 * when everything is here: nobody has seen a room that was not whole.
 */
import fs from 'node:fs'
import { open, sleep } from './browser.mjs'
import { blind } from './store-blind.mjs'

const [base, tier] = process.argv.slice(2)
const bytes = () => Number(fs.readFileSync('/sys/class/net/line1/statistics/rx_bytes', 'utf8'))
const browser = await open(['--mute-audio', '--no-sandbox', `--unsafely-treat-insecure-origin-as-secure=${base}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
const LARGE = /\/((?:artworks|models|videos)\/[^?]+)/
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 640, height: 360 })
  const cdp = await page.createCDPSession()
  await cdp.send('Network.enable')
  const files = new Map()
  const off = []
  let last = 0
  let first = 0
  cdp.on('Network.requestWillBeSent', (e) => {
    const m = LARGE.exec(e.request.url)
    if (!m || e.request.headers.range === 'bytes=0-0' || e.request.headers.Range === 'bytes=0-0') return
    files.set(e.requestId, { name: m[1], host: new URL(e.request.url).host, film: m[1].startsWith('videos/') && !m[1].endsWith('.jpg'), open: true })
    if (m[1].startsWith('videos/') && !m[1].endsWith('.jpg')) return
    first ||= Date.now()
    last = Date.now()
  })
  const over = (e) => {
    const f = files.get(e.requestId)
    if (!f) return
    f.open = false
    f.whole = !e.errorText
    if (!f.film) last = Date.now()
    if (e.errorText) off.push(`${f.host} ${f.name} ${e.errorText}`)
  }
  cdp.on('Network.loadingFinished', over)
  cdp.on('Network.loadingFailed', over)
  page.on('console', (m) => /failed to load|Could not load|Lost/i.test(m.text()) && console.log('   says', m.text().slice(0, 200)))
  page.on('pageerror', (e) => console.log('page error', e.message))
  await page.evaluateOnNewDocument(blind)
  await page.evaluateOnNewDocument(() => {
    window.__halts = []
    new PerformanceObserver((l) => l.getEntries().forEach((e) => e.duration > 1500 && window.__halts.push([(e.startTime / 1000).toFixed(1), (e.duration / 1000).toFixed(1)]))).observe({ type: 'longtask', buffered: true })
    const look = setInterval(() => {
      const s = window.__museum?.store
      if (s?.getState().sceneCompiled) { window.__made ??= performance.now() / 1000; clearInterval(look) }
    }, 100)
  })
  const at = bytes()
  const t = Date.now()
  // what the line carried, moment by moment
  const line = [[t, at]]
  const clock = setInterval(() => line.push([Date.now(), bytes()]), 250)
  await page.goto(`${base}/gallery?noanalytics&noarrival&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 600000 })
  let pressed = 0
  if (process.env.EARLY) {
    await page.waitForSelector('.ui-entry__skip', { timeout: 300000 })
    await page.evaluate(() => document.querySelector('.ui-entry__skip').click())
    pressed = (Date.now() - t) / 1000
  }
  await page.waitForFunction(() => (window.__museum?.store.getState().phase ?? 'loading') !== 'loading', { timeout: 900000, polling: 250 })
  const enter = (Date.now() - t) / 1000
  const wrong = []
  if (pressed) {
    const underWay = () => [...files.values()].filter((f) => f.open && !f.film).length
    // one press is enough
    await page.waitForFunction(() => window.__museum.store.getState().phase === 'entered', { timeout: 5000, polling: 100 }).catch(() => wrong.push('a second press was asked for'))
    const cases = () => page.evaluate(() => {
      const pieces = {}
      window.__museum.scene.traverse((o) => {
        const slug = /^object-gd-team-(.*)-object$/.exec(o.name)?.[1]
        if (!slug) return
        pieces[slug] = 0
        o.traverseVisible((m) => { if (m.isMesh && m.material.visible !== false) pieces[slug]++ })
      })
      return { pieces, line: document.querySelector('.ui-coming')?.firstChild?.textContent ?? '' }
    })
    const here = (slug) => [...files.values()].some((f) => f.name === `models/team/${slug}.glb` && f.whole)
    const picture = async (n) => { fs.mkdirSync('out', { recursive: true }); await page.screenshot({ path: `out/without-waiting-${process.env.RATE}-${n}.png` }) }
    await page.evaluate(() => window.__museum.teleport(-20, -14, 270, 0))
    const there = Date.now()
    let empty = 0, said = '', pictured = false
    for (;;) {
      const { pieces, line } = await cases()
      const all = Object.entries(pieces)
      const missing = all.filter(([, n]) => !n).length
      for (const [slug, n] of all) if (n && !here(slug)) wrong.push(`something else stands in the place of ${slug}`)
      empty = Math.max(empty, missing)
      said ||= line
      if (!all.length) wrong.push('the pieces of Gallery D were not found')
      if (missing && line && !pictured) { pictured = true; console.log(`   Gallery D ${((Date.now() - there) / 1000).toFixed(1)} s after going there: ${missing} of ${all.length} cases empty, "${line}", ${underWay()} files under way`); await picture('coming') }
      if ((!missing && !line) || !all.length || Date.now() - there > 300000) break
      await sleep(1000)
    }
    console.log(`   Gallery D is whole ${((Date.now() - there) / 1000).toFixed(1)} s after going there; at first ${empty} cases empty; said: "${said}"`)
    await sleep(2000)
    await picture('whole')
    if (Date.now() - there > 300000) wrong.push('Gallery D did not become whole')
    if (process.env.RATE === '3' && !pictured) wrong.push('nothing was missing in Gallery D: this run says nothing about empty cases')
    if (pictured && !said) wrong.push('no line says that works still come')
  }
  // what was drawn where the visitor stood
  const stood = []
  const go = process.env.GO
  const drawn = () => page.evaluate(() => {
    const { scene, visitor, held } = window.__museum
    const what = []
    const named = (o) => (o ? (o.name ? `${o.name}/${o.type}` : `${named(o.parent)}>${o.parent?.children.indexOf(o)}`) : '')
    scene.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isLine) what.push(named(o)) })
    const { x, z, yaw } = visitor
    return { x, z, yaw, what, n: what.length, room: held.room, says: document.querySelector('.ui-coming__line')?.textContent ?? '', button: !!document.querySelector('.ui-coming__go') }
  })
  const shot = async (n) => { fs.mkdirSync('out', { recursive: true }); await page.screenshot({ path: `out/go-${go}-${n}.png` }) }
  if (go) {
    await page.evaluate(() => document.querySelector('.ui-entry__enter').click())
    await page.waitForFunction(() => window.__museum.store.getState().phase === 'entered', { timeout: 5000 })
    await sleep(1500)
    const start = await drawn()
    stood.push(start)
    await shot('door')
    const since = Date.now()
    const sec = () => ((Date.now() - since) / 1000).toFixed(1)
    const at = [start.x, start.z]
    const moved = (d) => Math.hypot(d.x - at[0], d.z - at[1])
    if (go === 'walk') {
      await page.keyboard.down('w')
      let was = ''
      while (Date.now() - since < 90000) {
        const d = await drawn()
        if (stood.length < 40) stood.push(d)
        if ((d.room ?? '') !== was) { console.log(`   ${sec()} s: at ${d.x.toFixed(1)}, ${d.z.toFixed(1)} ${d.room ? `held on account of ${d.room}: "${d.says}"` : 'goes on'}`); was = d.room ?? ''; if (was) await sleep(700), await shot(`held-${was}`) }
        if (d.z < -20) break
        await sleep(500)
      }
      await page.keyboard.up('w')
    } else {
      const room = Number(go.replace('now-', ''))
      const name = await page.evaluate((k) => {
        document.querySelector('.ui-map__toggle')?.click()
        return new Promise((ok) => setTimeout(() => {
          const z = document.querySelectorAll('.ui-map__zone')[k]
          z.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
          ok(z.getAttribute('aria-label'))
        }, 500))
      }, room)
      await sleep(1500)
      const d = await drawn()
      console.log(`   ${name}: ${d.room ? `waits, "${d.says}"` : 'went at once'}`)
      if (!d.room) wrong.push('nothing was missing there: this run says nothing about waiting')
      if (d.room && (!d.says || !d.button)) wrong.push('no line or no choice while the visitor waits')
      await shot('waits')
      if (go.startsWith('now-')) {
        await page.evaluate(() => document.querySelector('.ui-coming__go')?.click())
        await sleep(1500)
        if (moved(await drawn()) < 3) wrong.push('the choice to go in at once does not go there')
        await shot('now')
        stood.length = 1
      } else {
        let here = d
        while (moved(here) < 3 && Date.now() - since < 300000) { await sleep(250); here = await drawn() }
        console.log(`   there after ${sec()} s`)
        if (moved(here) < 3) wrong.push('never came there')
        await sleep(600)
        stood.push(await drawn())
        await shot('there')
      }
    }
  }
  const mb = () => ((bytes() - at) / 1e6).toFixed(1)
  const atDoor = mb()
  const openAtDoor = [...files.values()].filter((f) => f.open && !f.film).length
  // until everything asked for has come and nothing new was asked for a while
  while (Date.now() - t < 900000 && (Date.now() - last < 15000 || [...files.values()].some((f) => f.open && !f.film))) await sleep(1000)
  // really ready: the last picture or model is there, and the programs are made
  await page.waitForFunction(() => window.__made, { timeout: 300000, polling: 500 }).catch(() => {})
  const made = (await page.evaluate(() => window.__made)) ?? NaN
  const all = mb()
  // the films begin behind the pictures; one that was given up would go to the other host a minute later
  await sleep(Math.max(0, 90000 - (Date.now() - t - enter * 1000)))
  const ready = Math.max((last - t) / 1000, made)
  if (go) {
    for (const [k, d] of stood.entries()) {
      await page.evaluate((x, z, yaw) => window.__museum.teleport(x, z, (-yaw * 180) / Math.PI), d.x, d.z, d.yaw)
      await sleep(700)
      const { n, what } = await drawn()
      if (k === stood.length - 1) await shot('all-here')
      const then = new Set(d.what)
      // a film's own words come and go with the film
        const missed = what.filter((o) => !then.has(o) && !o.startsWith('video-screens/'))
      if (missed.length || n !== d.n) console.log(`   at ${d.x.toFixed(1)}, ${d.z.toFixed(1)} ${d.n} things were drawn, ${n} when all is here; new: ${missed.slice(0, 6).join(', ')}`)
      if (missed.length) wrong.push(`something was missing at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`)
    }
    console.log(`   compared at ${stood.length} places, there ${stood.map((d) => d.n).join(' ')} things`)
  }
  clearInterval(clock)
  const l = [...files.values()].filter((f) => !f.film)
  // the line was idle: less than 50 kB came in a second, while pictures or models were still to come
  let gap = 0, longest = 0, idle = 0, from = 0
  const carried = []
  for (let k = 4; k < line.length; k++) {
    const [now, b] = line[k], [then, a] = line[k - 4], step = (now - line[k - 1][0]) / 1000
    if (now < first || now > last) continue
    if ((b - a) / ((now - then) / 1000) < 50_000) { gap += step; idle += step } else gap = 0
    if (gap > longest) { longest = gap; from = (now - t) / 1000 - gap }
  }
  for (let s = 0; s < (last - t) / 1000; s += 5) {
    const upTo = (sec) => line.findLast(([x]) => x <= t + sec * 1000)[1]
    carried.push(((upTo(s + 5) - upTo(s)) / 1e6).toFixed(1))
  }
  const halts = await page.evaluate(() => window.__halts).catch(() => [])
  console.log(`   the line, MB in every 5 s: ${carried.join(' ')}`)
  console.log(`   idle from the first picture or model asked for to the last one there: ${idle.toFixed(1)} s in all, ${longest.toFixed(1)} s at a stretch (from ${from.toFixed(1)} s)`)
  console.log(`   the page stood still: ${halts.map(([s, d]) => `${s} s for ${d} s`).join(', ')}`)
  const times = new Map()
  for (const f of files.values()) times.set(f.name, [...(times.get(f.name) ?? []), f.host])
  const twice = [...times].filter(([, h]) => new Set(h).size > 1)
  const left = l.filter((f) => f.open).length
  const hosts = {}
  for (const f of files.values()) hosts[f.host] = (hosts[f.host] ?? 0) + 1
  const row = `| ${process.env.NAME || base} | ${tier} | ${enter.toFixed(1)} s | ${atDoor} MB | ${openAtDoor} | ${((last - t) / 1000).toFixed(1)} s | ${made.toFixed(1)} s | ${ready.toFixed(1)} s | ${all} MB | ${times.size} | ${twice.length} | ${left} | ${idle.toFixed(1)} s |`
  console.log(`   asked: ${JSON.stringify(hosts)}; at two hosts: ${twice.slice(0, 5).map(([n]) => n).join(', ')}; broken off: ${off.length} ${off.slice(0, 4).join(' | ')}`)
  const head = '| what | quality | "Enter" | over the line by then | still on their way | last picture or model | programs made | really ready | over the line | files | at two hosts | never came | line idle |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
  if (pressed) console.log(`   "Enter without waiting" pressed after ${pressed.toFixed(1)} s`)
  console.log(head + row)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${head}${row}\n`)
  if (wrong.length) console.log(`WRONG ${[...new Set(wrong)].join('; ')}`)
  if (wrong.length || (pressed && (twice.length || left))) process.exitCode = 1
  if (process.env.NAME === 'branch' && (twice.length || left || (openAtDoor && !pressed && Number(process.env.RATE) >= 8))) process.exitCode = 1
} finally {
  await browser.close()
}
