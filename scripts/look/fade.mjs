/**
 * A work that arrives on the wall of a farther room after "Enter without waiting": does it come evenly, from the wall to the work, with its
 * label? Two works of Gallery D are held back until one stands before them; then the page's clock is stopped and set by hand,
 * so that each picture is of the very moment. Needs a real graphics chip.
 *   node scripts/look/fade.mjs <base> <tier> [outDir]
 * Per moment the mean colour of the cloth, its board, its label and the wall above. The parts of a work lie behind each other: were each mixed
 * with what is already drawn, the pale board would show through the cloth, pale and pink half way.
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { open, sleep } from './browser.mjs'

const [base, tier = 'high', out = 'out/fade'] = process.argv.slice(2)
const MOMENTS = [0, 75, 150, 225, 300, 450, 600]
/** the file, and x, z, compass heading, pitch: straight before the work */
const WORKS = { 'balotra-madder-medallion': [-26.4, -27.4, 270, 2], 'balotra-indigo-chaupar': [-14.9, -27, 90, 2] }
/** left, top, width, height in the picture of 1920 x 912: the cloth, the pale board around it, the label, the wall above */
/** So much of the way a work has come at the last moment: 0.93 was measured, the rest is the lamp above it, which lights up by itself a little later (lighting/SpotPool.tsx) */
const ENOUGH = 0.85
const PLACES = { cloth: [810, 280, 300, 300], board: [733, 300, 6, 260], label: [1228, 456, 22, 12], 'wall above': [860, 100, 200, 90] }
fs.mkdirSync(out, { recursive: true })
let bad = 0
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'WRONG'} ${text}`) }

const browser = await open(['--mute-audio'])
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('page error', e.message))
  // what the service worker fetches does not pass the door below
  await page.evaluateOnNewDocument(() => { if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {}) })
  await page.setRequestInterception(true)
  const held = Object.fromEntries(Object.keys(WORKS).map((w) => [w, []]))
  /** the first address of a work that is asked for; its full picture stays away, which would change the work half way */
  const first = {}
  const free = new Set()
  page.on('request', (r) => {
    const m = /\/artworks\/([\w-]+)\.([^?]*)/.exec(r.url())
    if (!m || !WORKS[m[1]]) return r.continue()
    first[m[1]] ??= m[2]
    if (free.has(m[1]) && m[2] === first[m[1]]) return r.continue()
    held[m[1]].push([m[2], r])
  })
  await page.evaluateOnNewDocument(() => {
    const real = performance.now.bind(performance)
    const later = window.setTimeout.bind(window)
    let still = null
    let calls = 0
    // a clock that stands still altogether would be divided by
    performance.now = () => (still === null ? real() : still + ++calls * 1e-4)
    window.__clock = { stop: () => (still = real()), set: (ms) => (still = ms), go: () => (still = null) }
    // FadeIn.tsx ends a fade so long after its beginning
    window.__ends = []
    window.setTimeout = (f, ms, ...a) => (still !== null && ms === 700 ? (window.__ends.push(f), 0) : later(f, ms, ...a))
  })
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForSelector('.ui-entry__skip', { timeout: 120000 })
  await page.evaluate(() => document.querySelector('.ui-entry__skip').click())
  await page.waitForFunction(() => window.__museum.store.getState().phase === 'entered', { timeout: 240000, polling: 100 })
  await page.addStyleTag({ content: 'body *:not(:has(canvas)):not(canvas) { visibility: hidden !important }' })
  for (const [work, place] of Object.entries(WORKS)) {
    await page.evaluate((v) => window.__museum.teleport(...v), place)
    // the reflections of the room settle, and everything else has come
    await sleep(12000)
    const shot = async (name) => {
      await page.evaluate(() => new Promise((ok) => { let n = 4; const f = () => (--n ? requestAnimationFrame(f) : ok()); f() }))
      const file = path.join(out, `${work}-${name}.png`)
      await page.screenshot({ path: file })
      return file
    }
    const t0 = await page.evaluate(() => { window.__ends.length = 0; return window.__clock.stop() })
    const wall = await shot('wall')
    free.add(work)
    for (const [f, r] of held[work]) if (f === first[work]) r.continue()
    const came = await page.waitForFunction(() => window.__ends.length > 0, { timeout: 60000, polling: 20 }).then(() => true, () => false)
    check(came, `${work} (${first[work]}, ${held[work].length} requests held) fades in after it has come`)
    if (!came) { await page.evaluate(() => window.__clock.go()); continue }
    const files = []
    for (const ms of MOMENTS) {
      await page.evaluate((t) => window.__clock.set(t), t0 + ms)
      files.push(await shot(String(ms).padStart(3, '0')))
    }
    await page.evaluate(() => { window.__ends.splice(0).forEach((f) => f()); window.__clock.set(performance.now() + 200) })
    const done = await shot('whole')
    await page.evaluate(() => window.__clock.go())
    await measure(work, wall, files, done)
  }
} finally {
  await browser.close()
}

async function measure(work, wallFile, files, doneFile) {
  const colours = async (f) => {
    const out = {}
    for (const [name, [left, top, width, height]] of Object.entries(PLACES)) {
      const { channels } = await sharp(await sharp(f).removeAlpha().extract({ left, top, width, height }).toBuffer()).stats()
      out[name] = channels.map((c) => c.mean)
    }
    return out
  }
  const wall = await colours(wallFile), done = await colours(doneFile)
  const all = await Promise.all(files.map(colours))
  const say = (c) => c.map((n) => Math.round(n)).join(' ')
  console.log(`\n${work}\n| moment | ${Object.keys(PLACES).join(' | ')} | cloth beside board, red green blue |\n|${'---|'.repeat(Object.keys(PLACES).length + 2)}`)
  /** the cloth's share of the board's brightness: the same at every moment, unless one shows through the other */
  const share = (c) => [0, 1, 2].map((k) => (c.cloth[k] - wall.cloth[k]) / (c.board[k] - wall.board[k]))
  const row = (name, c, more = '') => console.log(`| ${name} | ${Object.keys(PLACES).map((p) => say(c[p])).join(' | ')} | ${more} |`)
  row('before', wall)
  let most = 0
  const whole = share(done)
  for (const [k, c] of all.entries()) {
    const there = c.board[1] - wall.board[1] > 20
    if (there) most = Math.max(most, ...share(c).map((s, n) => s / whole[n]))
    row(`${MOMENTS[k]} ms`, c, there ? share(c).map((s) => s.toFixed(2)).join(' ') : '')
  }
  row('whole', done, whole.map((s) => s.toFixed(2)).join(' '))
  // the whole colour, not one channel: a label is brown on an indigo wall, darker in blue and lighter in red
  const off = (c, p) => Math.hypot(...[0, 1, 2].map((k) => c[p][k] - wall[p][k]))
  check(off(done, 'board') > 100 && off(done, 'label') > 35, 'work and label are where they are looked for')
  const way = (c, p) => off(c, p) / off(done, p)
  for (const p of ['board', 'label']) check(way(all[0], p) < 0.1 && way(all.at(-1), p) > ENOUGH && all.every((c, k) => !k || way(c, p) >= way(all[k - 1], p) - 0.01), `the ${p} comes steadily`)
  // both are mixed alike; the picture's tone curve holds dark colours back a little, 0.16 at the most as measured
  const apart = Math.max(...all.map((c) => Math.abs(way(c, 'board') - way(c, 'label'))))
  check(apart < 0.2, `the label comes with its work: ${apart.toFixed(2)} of the way apart at the most`)
  check(most < 1.4, `the board does not show through the cloth: the cloth is at most ${most.toFixed(2)} times as bright beside it as at the end`)
}
process.exit(bad ? 1 : 0)
