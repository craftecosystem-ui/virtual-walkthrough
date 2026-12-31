/**
 * The loading screen never scrolls, up, down or sideways, and nothing on it is cut off or covered: every window size, language and state.
 *   node scripts/look/fit.mjs http://localhost:3000 out
 */
import fs from 'node:fs'
import path from 'node:path'
import pp from 'puppeteer-core'
const [base = 'http://localhost:3000', out = 'out'] = process.argv.slice(2), wrong = [], win = process.platform === 'win32'
fs.mkdirSync(out, { recursive: true })
const wait = (ms) => new Promise((k) => setTimeout(k, ms))
const SIZES = [[1920, 1080], [1536, 730], [1366, 625], [1280, 560], [1024, 768], [768, 1024], [820, 1180], [412, 915], [390, 844], [390, 664], [360, 640], [360, 560], [320, 568], [915, 412], [844, 390], [667, 375], [640, 360], [568, 320], [2560, 1300]]
const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? (win ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'), headless: true, protocolTimeout: 600000, args: ['--enable-unsafe-swiftshader', '--mute-audio', '--no-sandbox'] })
async function look(p, name) {
  for (const [w, h] of SIZES) {
    await p.setViewport({ width: w, height: h }); await wait(160) // never as a phone: that would load the page anew and lose its state
    await p.mouse.move(w / 2, h / 2); await p.mouse.wheel({ deltaY: 500, deltaX: 300 })
    const r = await p.evaluate(async (ready) => {
      const right = () => !!document.querySelector('.ui-entry__enter') === ready
      for (let n = 0; n < 60 && !right(); n++) await new Promise((k) => setTimeout(k, 50))
      await new Promise((k) => setTimeout(k, 60))
      if (!right()) return { bad: ['not the state it should be in'], k: 1 }
      const W = innerWidth, H = innerHeight, bad = [], e = document.querySelector('.ui-entry'), i = e.querySelector('.ui-entry__inner'), box = (n) => n.getBoundingClientRect()
      for (let n = e; n; n = n.parentElement) { if (n.scrollTop || n.scrollLeft) bad.push(`${n.className || n.tagName} scrolled`); const o = getComputedStyle(n); for (const [a, s, c] of [[o.overflowY, n.scrollHeight, n.clientHeight], [o.overflowX, n.scrollWidth, n.clientWidth]]) if (/auto|scroll/.test(a) && s > c + 1) bad.push(`${n.className || n.tagName} can scroll by ${s - c}`) }
      if (scrollX || scrollY || document.documentElement.scrollWidth > W + 1 || document.documentElement.scrollHeight > H + 1) bad.push('the page scrolls')
      const bits = [...i.querySelectorAll('h1, p, a, button, .ui-kicker, .ui-progress, label')].filter((n) => !n.closest('.ui-sr-live') && n.getClientRects().length), over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
      // only what is drawn counts: the words themselves, not the box they are centred in
      const drawn = (n) => { if (n.matches('button, label, .ui-progress')) return box(n); const g = document.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect() }
      const edge = [...e.querySelectorAll('.ui-entry__logo, .ui-entry__lang, .ui-entry__footer')].filter((n) => n.getClientRects().length)
      for (const n of bits) { const q = drawn(n), what = (n.className || n.tagName) + ''; if (q.top < -0.5 || q.left < -0.5 || q.right > W + 0.5 || q.bottom > H + 0.5) bad.push(`${what} is cut off`); for (const k of edge) if (over(q, drawn(k).width ? drawn(k) : box(k))) bad.push(`${what} meets ${k.className}`) }
      return { bad: [...new Set(bad)], k: i.style.zoom || 1 }
    }, name.startsWith('ready'))
    if (w >= 360 && h >= 640 && +r.k < 1) r.bad.push(`letters drawn smaller, at ${(+r.k).toFixed(2)}`)
    const size = `${w}x${h}`; if (r.bad.length) { wrong.push(size); console.log('WRONG', name, size, r.bad.join('; ')) } else console.log('ok   ', name, size, `drawn at ${(+r.k).toFixed(2)}`)
    if ([[1366, 625], [360, 640], [667, 375], [1920, 1080]].some((q) => q[0] === w && q[1] === h) || r.bad.length) await p.screenshot({ path: path.join(out, `fit-${name}-${size}.jpg`), type: 'jpeg', quality: 80 })
  }
}
for (const lang of ['en', 'hi', 'bn', 'ml', 'ta', 'ks']) {
  const c = await b.createBrowserContext(), p = await c.newPage(); await p.setBypassServiceWorker(true); await p.setRequestInterception(true)
  // neither the models nor the works' pictures arrive: the way in without waiting is offered too
  p.on('request', (r) => (/\.(glb|bin|webp|avif|jpe?g)(\?|$)/.test(r.url()) ? undefined : r.continue()))
  // the rooms behind the screen are not drawn while it is measured: without a graphics chip they would leave no time for anything else
  await p.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.__rest ? 0 : raf(f)) })
  await p.goto(`${base}/gallery?quality=low&lang=${lang}`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ui-entry__title', { timeout: 120000 })
  await p.waitForFunction(() => window.__museum?.store, { timeout: 120000, polling: 250 })
  // some museums finish loading in the meantime: the state is held where the check wants it
  await p.evaluate(() => { window.__rest = true; const st = window.__museum.store, hold = () => { if (st.getState().phase !== window.__want) st.setState({ phase: window.__want }) }; window.__want = 'loading'; st.subscribe(hold); window.__hold = hold; hold() }); await wait(10000) // long enough for the note about a slow line
  await look(p, `loading-${lang}`)
  await p.evaluate(() => { window.__want = 'ready'; window.__hold() }); await p.waitForSelector('.ui-entry__enter', { timeout: 20000, visible: false })
  await look(p, `ready-${lang}`); await c.close()
}
await b.close(); if (wrong.length) { console.log(`WRONG: ${wrong.length} sizes`); process.exit(1) }
