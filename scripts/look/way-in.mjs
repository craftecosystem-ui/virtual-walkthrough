/**
 * What a first visit waits for: from the address to "Enter", with a browser that has never been here, then a round through the rooms.
 *   node scripts/look/way-in.mjs <base> <tier> <line, see slow.mjs> [rounds] [outDir: pictures of the rooms]
 * ROUND=2: the number of the first round, where every round is a run of its own. FIGURES=<file>: every round is noted there, and the table of all
 * rounds so far is printed after each, so that a job that is cut off has said what it knew.
 */
import fs from 'node:fs'
import path from 'node:path'
import { open, sleep } from './browser.mjs'
import { slow } from './slow.mjs'

const [base, tier = 'medium', line = '0', rounds = '2', out = ''] = process.argv.slice(2)
const FIXED = process.env.STATIC ? '&static' : ''
/** x, z, compass heading, pitch: before works that hang on the walls, in the order somebody walks */
const ROOMS = {
  atrium: [0, 18.6, 0, 0],
  reception: [0, 5, 0, 0],
  'gallery-a': [-6, -8, 270, 0],
  'gallery-b': [6, -8, 90, 0],
  'craft-court': [0, -26, 0, 0],
  'gallery-d': [-20, -14, 270, 0],
  theatre: [-13, 9, 270, 0],
  workshop: [15, 10, 90, 0],
  courtyard: [20.6, -17, 0, 0],
}
const kindOf = (u) => {
  const m = /\/(artworks|videos|models|_next|brand|api)\/[^?]*?(\.1024\.webp|\.2048\.webp|\.\w+)?(\?|$)/.exec(u)
  if (!m) return 'other'
  return m[1] === 'artworks' ? (/\.(1024|2048)\./.test(m[2] ?? '') ? 'pictures' : 'full pictures') : m[1] === '_next' ? 'code and fonts' : m[1]
}
const mb = (n) => (n / 1e6).toFixed(1)

async function visit(round) {
  const door = await slow(line, base)
  const browser = await open([...door.args, '--mute-audio'])
  try {
    const page = await browser.newPage()
    const cdp = await page.createCDPSession()
    await cdp.send('Network.enable')
    const files = new Map()
    let t0 = 0
    cdp.on('Network.requestWillBeSent', (e) => {
      t0 ||= e.timestamp
      if (/^http/.test(e.request.url)) files.set(e.requestId, { url: e.request.url, from: e.timestamp - t0, to: null, size: 0 })
    })
    cdp.on('Network.responseReceived', (e) => {
      const f = files.get(e.requestId)
      if (f) f.status = e.response.status
      if (f) f.size = Number(Object.entries(e.response.headers).find(([k]) => k.toLowerCase() === 'content-length')?.[1] ?? 0)
    })
    cdp.on('Network.loadingFinished', (e) => {
      const f = files.get(e.requestId)
      if (f) f.to = e.timestamp - t0
      if (f) f.size ||= e.encodedDataLength
    })
    page.on('pageerror', (e) => console.log('page error', e.message))
    await page.evaluateOnNewDocument(() => {
      // how many programs there are when the preparation says it is ready: more at the door were built while the first picture was drawn
      const look = setInterval(() => {
        const m = window.__museum
        if (!m?.store || !m.gl) return
        clearInterval(look)
        m.store.subscribe((s, was) => { if (s.sceneCompiled && !was.sceneCompiled) window.__ready = m.gl.info.programs.map((p) => p.id) })
      }, 50)
      // the films, to hold them still for the pictures of the rooms
      window.__films = []
      const make = document.createElement.bind(document)
      document.createElement = (...a) => { const e = make(...a); if (String(a[0]).toLowerCase() === 'video') window.__films.push(e); return e }
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () { return window.__still ? Promise.resolve() : play.call(this) }
      window.__long = []
      window.__frames = []
      if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) new PerformanceObserver((l) => l.getEntries().forEach((e) => e.duration > 300 && window.__frames.push([e.startTime, e.duration, [...e.scripts].sort((a, b) => b.duration - a.duration).slice(0, 2).map((s) => `${s.invoker.replace(/^https?:.*\//, '')} ${s.sourceFunctionName} ${Math.round(s.duration)}`).join(' + ')]))).observe({ type: 'long-animation-frame', buffered: true })
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true })
    })
    if (process.env.PROFILE) {
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.setSamplingInterval', { interval: 5000 })
      await cdp.send('Profiler.start')
    }
    if (process.env.FEW) {
      // the blur of the rooms' reflections takes minutes without a graphics chip, before and after alike
      await page.evaluateOnNewDocument(() => {
        const real = WebGL2RenderingContext.prototype.shaderSource
        WebGL2RenderingContext.prototype.shaderSource = function (shader, text) {
          real.call(this, shader, text.replace(/#define GGX_SAMPLES \d+/, '#define GGX_SAMPLES 2'))
        }
      })
    }
    await page.goto(`${base}/gallery?noanalytics${process.env.FLIGHT ? '' : '&noarrival'}&quality=${tier}${FIXED}`, { waitUntil: 'domcontentloaded', timeout: 240000 })
    const began = await page.evaluate(() => performance.timeOrigin)
    const now = () => page.evaluate(() => performance.now() / 1000)
    await page.waitForFunction(() => (window.__museum?.store.getState().phase ?? 'loading') !== 'loading', { timeout: 240000, polling: 100 })
    const ready = await now()
    if (process.env.PROFILE) {
      const { profile } = await cdp.send('Profiler.stop')
      const nodes = new Map(profile.nodes.map((n) => [n.id, n]))
      for (const n of profile.nodes) for (const c of n.children ?? []) nodes.get(c).parent = n
      const own = new Map()
      profile.samples.forEach((id, k) => {
        const n = nodes.get(id)
        const way = []
        for (let p = n; p && way.length < 6; p = p.parent) way.push(`${p.callFrame.functionName || '?'}${p.callFrame.url ? `@${p.callFrame.url.split('/').pop().slice(0, 12)}:${p.callFrame.columnNumber}` : ''}`)
        const name = way.join(' < ')
        own.set(name, (own.get(name) ?? 0) + profile.timeDeltas[k] / 1e6)
      })
      for (const [name, s] of [...own].filter(([n]) => !/^\(idle|^\(program/.test(n)).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`   profile ${s.toFixed(1)} s ${name}`)
    }
    const own = new URL(base).host
    const before = [...files.values()].filter((f) => f.from < ready)
    const kinds = {}
    for (const f of before) {
      const k = (kinds[kindOf(f.url)] ??= { n: 0, size: 0, first: f.from, last: 0, open: 0, elsewhere: 0 })
      k.n++
      k.size += f.size
      if (new URL(f.url).host !== own) k.elsewhere++
      if (f.to === null || f.to > ready) k.open++
      else k.last = Math.max(k.last, f.to)
    }
    const large = ['pictures', 'models'].map((k) => kinds[k]).filter(Boolean)
    const r = { ready, last: Math.max(...large.map((k) => k.last)), missing: large.reduce((n, k) => n + k.open, 0), tookIn: { ...door.took } }
    console.log(`round ${round}: "Enter" after ${ready.toFixed(1)} s; the last picture or model of the opening after ${r.last.toFixed(1)} s, ${r.missing} still missing at the door`)
    for (const [k, v] of Object.entries(kinds)) console.log(`   ${k.padEnd(15)} ${String(v.n).padStart(4)} files ${mb(v.size).padStart(6)} MB, from ${v.first.toFixed(1)} s, the last after ${v.last.toFixed(1)} s${v.open ? `, ${v.open} not finished` : ''}${v.elsewhere ? `, ${v.elsewhere} from another host` : ''}`)
    r.haltBefore = await page.evaluate(() => Math.max(0, ...window.__long.map((l) => l[1])))
    // while the museum makes itself ready and draws its first pictures, the opening screen has to stay lively (still.mjs holds all that back)
    r.preparing = await page.evaluate((until) => {
      const from = performance.getEntriesByName('museum-prepares').at(-1)?.startTime
      // a door that opened before all was ready says nothing about it
      return from === undefined || from > until || !window.__ready ? null : Math.max(0, ...window.__long.filter((l) => l[0] + l[1] > from && l[0] < until).map((l) => l[1]))
    }, ready * 1000)
    if (r.preparing !== null) console.log(`   halt at the opening screen while it is made ready: ${Math.round(r.preparing)} ms at the longest`)
    const programs = () => page.evaluate(() => (window.__museum.gl?.info.programs ?? []).map((p) => [p.id, p.name, p.cacheKey]))
    const prepared = await page.evaluate(() => window.__ready ?? [])
    const chip = await page.evaluate(() => { const g = window.__museum.gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })
    if (round === 1) console.log(`   graphics: ${chip}`)
    const built = new Map((await programs()).map((p) => [p[0], p]))
    await page.focus('.ui-entry__enter').catch(() => {})
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__museum.store.getState().phase === 'entered', { timeout: 30000, polling: 100 })
    const inside = await page.evaluate(() => performance.now())
    await sleep(process.env.FLIGHT ? 14000 : 3000)
    const waits = []
    for (const [id, v] of Object.entries(ROOMS)) {
      const since = files.size
      const at = await now()
      await page.evaluate((v) => window.__museum.teleport(...v), v)
      // until the full pictures of the works close by have come
      for (let k = 0; k < 60; k++) {
        await sleep(500)
        const more = [...files.values()].slice(since)
        if (k > 5 && more.every((f) => f.to !== null || /\/videos\//.test(f.url))) break
      }
      const full = [...files.values()].slice(since).filter((f) => kindOf(f.url) === 'full pictures' && f.to !== null)
      waits.push(...full.map((f) => f.to - f.from))
      if (full.length) console.log(`   ${id}: ${full.length} full pictures, ${mb(full.reduce((n, f) => n + f.size, 0))} MB, all there after ${(Math.max(...full.map((f) => f.to)) - at).toFixed(1)} s`)
      if (out && round <= 2) {
        fs.mkdirSync(out, { recursive: true })
        // every film at the same moment, and the visitor at rest where he was put
        await page.evaluate(async (v) => {
          window.__still = true
          const shown = (f, does) => new Promise((ok) => { const h = setTimeout(ok, 5000); (f.requestVideoFrameCallback ?? ((g) => f.addEventListener('seeked', g, { once: true }))).call(f, () => (clearTimeout(h), ok())); does() })
          for (const f of window.__films) if (f.readyState >= 2) { f.pause(); await shown(f, () => (f.currentTime = 1)) }
          window.__museum.teleport(...v)
        }, v)
        await sleep(3000)
        await page.screenshot({ path: path.join(out, `${tier}-${id}-${round}.png`) })
        await page.evaluate(() => { window.__still = false })
      }
    }
    const late = (await programs()).filter((p) => !built.has(p[0]))
    console.log(`   programs: ${prepared.length} prepared, ${built.size} at the door (${[...built.values()].filter((p) => !prepared.includes(p[0])).map((p) => p[1]).join(', ')}), ${late.length} built later${late.length ? `: ${late.map((p) => p[1]).join(', ')}` : ''}`)
    r.haltAfter = await page.evaluate((from) => Math.max(0, ...window.__long.filter((l) => l[0] > from).map((l) => l[1])), inside)
    const early = await page.evaluate((from) => window.__frames.filter((l) => l[0] + l[1] > from && l[0] < from + 30000).reduce((n, l) => n + l[1], 0), inside)
    r.sum = ready + early / 1000
    const marks = await page.evaluate(() => ['museum-prepares', 'museum-programs', 'museum-pictures', 'museum-prepared'].map((m) => performance.getEntriesByName(m).at(-1)?.startTime).map((m) => (m ? (m / 1000).toFixed(1) : '-')).join(', '))
    console.log(`   made ready: begun, programs built, pictures on the card, all drawn once, after ${marks} s`)
    console.log(`   "Enter" and all halts over 0.3 s in the 30 s after it, together: ${(ready + early / 1000).toFixed(1)} s (${(early / 1000).toFixed(1)} s of halts)`)
    r.full = waits.sort((a, b) => a - b)[waits.length >> 1] ?? 0
    r.took = { ...door.took }
    r.bad = [...files.values()].filter((f) => f.status >= 400 && !/\/api\//.test(f.url)).map((f) => `${f.status} ${f.url}`)
    r.twice = door.asked
    for (const [at, ms, by] of (await page.evaluate(() => window.__frames)).sort((a, b) => b[1] - a[1]).slice(0, 6).sort((a, b) => a[0] - b[0])) console.log(`   halt at ${(at / 1000).toFixed(1)} s, ${Math.round(ms)} ms: ${by}`)
    const hosts = (t) => Object.entries(t).filter(([, n]) => n > 1e5).map(([h, n]) => `${h} ${mb(n)} MB`).join(', ')
    console.log(`   longest halt ${Math.round(r.haltBefore)} ms before the door, ${Math.round(r.haltAfter)} ms in the rooms; a full picture takes ${r.full.toFixed(2)} s`)
    console.log(`   on the line until "Enter": ${hosts(r.tookIn)}; the whole visit: ${hosts(r.took)}`)
    if (r.bad.length) console.log(`   not there: ${[...new Set(r.bad)].slice(0, 8).join(', ')}`)
    void began
    return r
  } finally {
    await browser.close()
    door.close()
  }
}
/** LIMIT=1000: so many milliseconds the opening screen may stand still while the museum is made ready. */
const LIMIT = Number(process.env.LIMIT) || Infinity
const all = []
/** The middle of all rounds of each kind, from the file they share. */
function soFar(r) {
  fs.mkdirSync(path.dirname(process.env.FIGURES), { recursive: true })
  fs.appendFileSync(process.env.FIGURES, `${JSON.stringify({ what: process.env.NAME, line, ready: r.ready, last: r.last, sum: r.sum, before: r.haltBefore / 1000, after: r.haltAfter / 1000 })}\n`)
  const kinds = new Map()
  for (const l of fs.readFileSync(process.env.FIGURES, 'utf8').trim().split('\n').map((l) => JSON.parse(l))) kinds.set(`${l.line} | ${l.what}`, [...(kinds.get(`${l.line} | ${l.what}`) ?? []), l])
  const mid = (list, of) => list.map((l) => l[of]).sort((a, b) => a - b)[list.length >> 1].toFixed(1)
  const each = (list, of) => list.map((l) => l[of].toFixed(1)).join(', ')
  console.log('\nso far (the middle; each round in brackets)\n| line | what | "Enter" | with the halts of the next 30 s | last file | longest halt before | in the rooms |\n|---|---|---|---|---|---|---|')
  for (const [k, list] of kinds) console.log(`| ${k} | ${mid(list, 'ready')} (${each(list, 'ready')}) | ${mid(list, 'sum')} (${each(list, 'sum')}) | ${mid(list, 'last')} | ${mid(list, 'before')} | ${mid(list, 'after')} |`)
}
const FIRST = Number(process.env.ROUND) || 1
for (let k = FIRST; k < FIRST + +rounds; k++) {
  const r = await visit(k)
  all.push(r)
  if (process.env.FIGURES) soFar(r)
}
if (all.some((r) => LIMIT < Infinity && !(r.preparing !== null && r.preparing <= LIMIT))) {
  console.log(`WRONG the opening screen stood still for more than ${LIMIT} ms while the museum was made ready, or the door opened before that was done`)
  process.exitCode = 1
}
const middle = (f) => all.map(f).sort((a, b) => a - b)[all.length >> 1]
const total = (r) => Object.values(r.took).reduce((a, b) => a + b, 0)
const row = `| ${process.env.NAME ?? base} | ${tier} | ${line} | ${middle((r) => r.ready).toFixed(1)} s | ${middle((r) => r.last).toFixed(1)} s | ${middle((r) => r.missing)} | ${middle((r) => r.full).toFixed(2)} s | ${Math.round(middle((r) => r.haltBefore))} / ${Math.round(middle((r) => r.haltAfter))} ms | ${mb(middle(total))} MB |`
console.log(`\n| what | quality | line | "Enter" | last file of the opening | missing then | a full picture | longest halt before / after | whole visit |\n|---|---|---|---|---|---|---|---|---|\n${row}`)
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| what | quality | line | "Enter" | last file of the opening | missing then | a full picture | longest halt before / after | whole visit |\n|---|---|---|---|---|---|---|---|---|\n${row}\n`)
