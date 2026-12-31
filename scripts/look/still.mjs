/**
 * The opening screen keeps its size and its place while one waits, through the tips, the words about the wait and the way in without waiting;
 * then it comes to rest and its door opens at the first click: every language, three windows, with and without reduced motion.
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
/** Looks at it for so long, but at least fifteen times: a busy runner takes longer, that is no fault of the page. */
const watch = (p, what, ms, till = 0) => p.evaluate(async ([what, ms, till]) => {
  // what comes in with a movement of its own has arrived: on a busy runner a second of it takes several
  await Promise.race([new Promise((k) => setTimeout(k, 20000)), Promise.all(document.querySelector('.ui-entry').getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))])
  const seen = [], t = performance.now(), also = new Set()
  while (performance.now() - t < ms || performance.now() < till || seen.length < 15) {
    if (performance.now() - t > 120000) return { looks: seen.length, late: true, moves: 0, boxes: [], also: [], at: seen.at(-1) }
    for (const q of ['.ui-entry__wait', '.ui-entry__skip', '.ui-entry__tip']) for (const e of document.querySelectorAll(q)) if (getComputedStyle(e).visibility !== 'hidden') also.add(q + (q.endsWith('skip') ? '' : e.textContent))
    const q = document.querySelector(what)?.getBoundingClientRect()
    if (!q) return { lost: true }
    seen.push([q.left, q.top, q.width, q.height])
    await new Promise((k) => setTimeout(k, 100))
  }
  const moves = seen.filter((q, n) => n && q.some((v, k) => Math.abs(v - seen[n - 1][k]) > 0.5)).length
  const k = seen.findIndex((q, n) => n && q.some((v, m) => Math.abs(v - seen[n - 1][m]) > 0.5)), first = k > 0 ? `, first from ${seen[k - 1].map((v) => v.toFixed(1)).join(' ')} to ${seen[k].map((v) => v.toFixed(1)).join(' ')} at look ${k + 1}` : ''
  return { looks: seen.length, moves, first, boxes: [...new Set(seen.map((q) => q.slice(2).map(Math.round).join('x')))].slice(0, 5), also: [...also], at: seen.at(-1) }
}, [what, ms, till])
/** The page with its door held shut. `hold`: the works never come, as on a line that is very slow, and the way in without waiting is offered. */
async function door(p, lang, motion, [width, height], hold) {
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion }]); await p.setViewport({ width, height }); await p.setBypassServiceWorker(true); await p.setRequestInterception(true) // what the service worker fetches is not held back
  p.on('request', (r) => (hold && /\.(glb|bin|webp|avif|jpe?g)(\?|$)/.test(r.url()) ? undefined : r.continue()))
  // the rooms behind the screen are not drawn while it is measured: without a graphics chip they would leave no time for anything else
  await p.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.__rest ? 0 : raf(f))
    // nor made ready, which happens outside that loop (effects/Precompile.tsx); that the screen stays lively meanwhile is measured by way-in.mjs (LIMIT)
    for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'compileShader', 'linkProgram', 'texImage2D', 'texSubImage2D', 'generateMipmap']) { const real = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { if (!window.__rest) real.apply(this, a) } } })
  await p.goto(`${base}/gallery?quality=low&noanalytics&noarrival&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('.ui-entry__title', { timeout: 120000 })
  await p.waitForFunction(() => window.__museum?.store && document.fonts.status === 'loaded', { timeout: 120000, polling: 250 })
  await p.evaluate(() => {
    window.__rest = true; window.__want = 'loading'; const st = window.__museum.store
    window.__hold = () => { const { phase } = st.getState(); if (phase === 'entered') window.__entered = true; if (phase !== window.__want) st.setState({ phase: window.__want }) }
    st.subscribe(window.__hold); window.__hold()
  }); await wait(1500)
  const is = await p.evaluate(() => document.documentElement.lang), tag = lang === 'en' ? 'en' : LANGUAGES.find((l) => l.id === lang).tag
  if (is !== tag) throw new Error(`the page speaks ${is}, not ${tag}`)
}
const tell = (name, bad, r) => { looks++; if (bad.length) { wrong.push(name); console.log('WRONG', name, bad.join('; ')) } else console.log('ok   ', name, r.boxes.join(', '), `${r.looks} looks`) }
/** In the first window everything comes, in the two others nothing does: both ways of waiting are seen, with and without motion. */
async function look(lang, motion, size) {
  const c = await b.createBrowserContext(), p = await c.newPage(), slow = !!size && size !== SIZES[0], how = motion === 'reduce' ? 'reduced motion' : 'full motion'
  try {
    await door(p, lang, motion, size ?? SIZES[0], slow)
    if (size) {
      // two tips, the word about the wait, a tip, and "almost there" after 22 s: nothing of the screen may grow, shrink or move for it
      const bad = [], r = await watch(p, '.ui-entry__title', 2500, 27000)
      if (r.lost) bad.push('not there')
      else {
        if (r.late) bad.push(`only ${r.looks} looks in two minutes`)
        if (r.moves) bad.push(`moves ${r.moves} times in ${r.looks} looks: ${r.boxes.join(', ')}${r.first}`)
        if (r.also.length < 3) bad.push(`not everything was seen: ${r.also.join(' | ')}`)
        if (slow && !r.also.includes('.ui-entry__skip')) bad.push('the way in without waiting was not offered')
        else if (slow) {
          // pressed, it says that one goes in soon, and still nothing moves
          await p.click('.ui-entry__skip')
          const after = await watch(p, '.ui-entry__title', 1500)
          if (!(await p.evaluate(() => !!document.querySelector('.ui-entry__wait[role=status]') && !document.querySelector('.ui-entry__skip')))) bad.push('the way in without waiting does not answer')
          if (after.lost || after.moves || after.at.some((v, k) => Math.abs(v - r.at[k]) > 0.5)) bad.push('moves when it is pressed')
        }
      }
      tell(`${lang} ${size.join('x')} ${how} loading`, bad, r)
    } else {
      await p.evaluate(() => { window.__want = 'ready'; window.__hold() }); await wait(1500)
      for (const [w, h] of SIZES) {
        await p.setViewport({ width: w, height: h }); await wait(800)
        const bad = [], r = await watch(p, '.ui-entry__enter', 5000)
        if (r.lost) bad.push('not there')
        else {
          if (r.late) bad.push(`only ${r.looks} looks in two minutes`)
          if (r.moves) bad.push(`moves ${r.moves} times in ${r.looks} looks: ${r.boxes.join(', ')}${r.first}`)
          await p.evaluate(() => { window.__entered = false }); await p.mouse.click(r.at[0] + r.at[2] / 2, r.at[1] + r.at[3] / 2); await wait(300)
          if (!(await p.evaluate(() => window.__entered))) bad.push('one click does not enter')
          await p.mouse.move(2, 2)
        }
        tell(`${lang} ${w}x${h} ${how} ready`, bad, r)
      }
    }
  } catch (e) { wrong.push(lang); console.log('WRONG', lang, how, size?.join('x') ?? 'ready', e.message.slice(0, 200)) } finally { await c.close().catch(() => {}) }
}
const todo = LANGS.flatMap((l) => ['reduce', 'no-preference'].flatMap((m) => [undefined, ...SIZES].map((s) => [l, m, s])))
await Promise.all(Array.from({ length: +opt('pages', 4) }, async () => { while (todo.length) await look(...todo.shift()) }))
const due = LANGS.length * 2 * 2 * SIZES.length
if (looks !== due) { wrong.push('looks'); console.log(`WRONG ${looks} of ${due} looks were taken`) }
await b.close(); console.log(wrong.length ? `WRONG: ${wrong.length}` : 'all good'); process.exit(wrong.length ? 1 : 0)
