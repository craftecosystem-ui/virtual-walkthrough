/**
 * The opening screen comes to rest and its door opens at the first click: every language, three windows, with and without reduced motion.
 *   node scripts/look/still.mjs http://localhost:3000 [--langs=ta,ml] [--pages=4]
 */
import pp from 'puppeteer-core'
import { LANGUAGES } from '../../src/museum/i18n/languages.ts'
const [base = 'http://localhost:3000', ...flags] = process.argv.slice(2), opt = (n, d) => flags.find((f) => f.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d
const LANGS = opt('langs', LANGUAGES.filter((l) => l.shown).map((l) => l.id).join()).split(','), SIZES = [[1440, 900], [1536, 695], [390, 844]], wrong = [], strange = LANGS.filter((id) => !LANGUAGES.some((l) => l.id === id && l.shown))
if (strange.length) { console.log(`WRONG no such language: ${strange.join(', ')}`); process.exit(1) }
let looks = 0
const wait = (ms) => new Promise((k) => setTimeout(k, ms))
const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'), headless: true, protocolTimeout: 600000, args: ['--enable-unsafe-swiftshader', '--mute-audio', '--no-sandbox'] })
const watch = (p, what, ms) => p.evaluate(async ([what, ms]) => {
  const seen = [], t = performance.now()
  while (performance.now() - t < ms) {
    const q = document.querySelector(what)?.getBoundingClientRect()
    if (!q) return { lost: true }
    seen.push([q.left, q.top, q.width, q.height])
    await new Promise((k) => setTimeout(k, 100))
  }
  const moves = seen.filter((q, n) => n && q.some((v, k) => Math.abs(v - seen[n - 1][k]) > 0.5)).length
  return { looks: seen.length, moves, boxes: [...new Set(seen.map((q) => q.slice(2).map(Math.round).join('x')))].slice(0, 5), at: seen.at(-1) }
}, [what, ms])
async function look(lang, motion) {
  const c = await b.createBrowserContext(), p = await c.newPage()
  try {
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion }]); await p.setViewport({ width: SIZES[0][0], height: SIZES[0][1] }); await p.setRequestInterception(true)
    p.on('request', (r) => (/\.(glb|bin)(\?|$)/.test(r.url()) ? undefined : r.continue())) // the models never arrive
    // the rooms behind the screen are not drawn while it is measured: without a graphics chip they would leave no time for anything else
    await p.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.__rest ? 0 : raf(f))
      // nor made ready, which happens outside that loop (effects/Precompile.tsx); that the screen stays lively meanwhile is measured by way-in.mjs (LIMIT)
      for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'compileShader', 'linkProgram', 'texImage2D', 'texSubImage2D', 'generateMipmap']) { const real = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { if (!window.__rest) real.apply(this, a) } } })
    await p.goto(`${base}/gallery?quality=low&noanalytics&noarrival&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('.ui-entry__title', { timeout: 120000 })
    await p.waitForFunction(() => window.__museum?.store, { timeout: 120000, polling: 250 })
    await p.evaluate(() => {
      window.__rest = true; window.__want = 'loading'; const st = window.__museum.store
      window.__hold = () => { const { phase } = st.getState(); if (phase === 'entered') window.__entered = true; if (phase !== window.__want) st.setState({ phase: window.__want }) }
      st.subscribe(window.__hold); window.__hold()
    }); await wait(1500)
    const is = await p.evaluate(() => document.documentElement.lang), tag = lang === 'en' ? 'en' : LANGUAGES.find((l) => l.id === lang).tag
    if (is !== tag) throw new Error(`the page speaks ${is}, not ${tag}`)
    for (const phase of ['loading', 'ready']) {
      await p.evaluate((v) => { window.__want = v; window.__hold() }, phase); await wait(1500)
      for (const [w, h] of SIZES) {
        await p.setViewport({ width: w, height: h }); await wait(800)
        const name = `${lang} ${w}x${h} ${motion === 'reduce' ? 'reduced motion' : 'full motion'} ${phase}`, bad = []
        // while it loads the figures and the tip change; the button may not move at all
        const r = await watch(p, phase === 'ready' ? '.ui-entry__enter' : '.ui-entry__title', phase === 'ready' ? 5000 : 2500)
        if (r.lost) bad.push('not there')
        else {
          if (r.looks < 10) bad.push(`only ${r.looks} looks`)
          if (r.moves > (phase === 'ready' ? 0 : 3)) bad.push(`moves ${r.moves} times in ${r.looks} looks: ${r.boxes.join(', ')}`)
          if (phase === 'ready') {
            await p.evaluate(() => { window.__entered = false }); await p.mouse.click(r.at[0] + r.at[2] / 2, r.at[1] + r.at[3] / 2); await wait(300)
            if (!(await p.evaluate(() => window.__entered))) bad.push('one click does not enter')
            await p.mouse.move(2, 2)
          }
        }
        looks++
        if (bad.length) { wrong.push(name); console.log('WRONG', name, bad.join('; ')) } else console.log('ok   ', name, r.boxes.join(', '))
      }
    }
  } catch (e) { wrong.push(lang); console.log('WRONG', lang, motion, e.message.slice(0, 200)) } finally { await c.close().catch(() => {}) }
}
const todo = LANGS.flatMap((l) => [[l, 'reduce'], [l, 'no-preference']])
await Promise.all(Array.from({ length: +opt('pages', 4) }, async () => { while (todo.length) await look(...todo.shift()) }))
const due = LANGS.length * 2 * 2 * SIZES.length
if (looks !== due) { wrong.push('looks'); console.log(`WRONG ${looks} of ${due} looks were taken`) }
await b.close(); console.log(wrong.length ? `WRONG: ${wrong.length}` : 'all good'); process.exit(wrong.length ? 1 : 0)
