/** One first visit on the line of line.sh: "Enter", the last file, the bytes, and what was asked for twice. */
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
  cdp.on('Network.requestWillBeSent', (e) => {
    const m = LARGE.exec(e.request.url)
    if (!m || e.request.headers.range === 'bytes=0-0' || e.request.headers.Range === 'bytes=0-0') return
    files.set(e.requestId, { name: m[1], host: new URL(e.request.url).host, film: m[1].startsWith('videos/'), open: true })
    last = Date.now()
  })
  const over = (e) => {
    const f = files.get(e.requestId)
    if (!f) return
    f.open = false
    if (!f.film) last = Date.now()
    if (e.errorText) off.push(`${f.host} ${f.name} ${e.errorText}`)
  }
  cdp.on('Network.loadingFinished', over)
  cdp.on('Network.loadingFailed', over)
  page.on('console', (m) => /failed to load|Could not load|Lost/i.test(m.text()) && console.log('   says', m.text().slice(0, 200)))
  page.on('pageerror', (e) => console.log('page error', e.message))
  await page.evaluateOnNewDocument(blind)
  await page.evaluateOnNewDocument(() => {
    const look = setInterval(() => {
      const s = window.__museum?.store
      if (s?.getState().sceneCompiled) { window.__made ??= performance.now() / 1000; clearInterval(look) }
    }, 100)
  })
  const at = bytes()
  const t = Date.now()
  await page.goto(`${base}/gallery?noanalytics&noarrival&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 600000 })
  await page.waitForFunction(() => (window.__museum?.store.getState().phase ?? 'loading') !== 'loading', { timeout: 900000, polling: 250 })
  const enter = (Date.now() - t) / 1000
  const mb = () => ((bytes() - at) / 1e6).toFixed(1)
  const atDoor = mb()
  const openAtDoor = [...files.values()].filter((f) => f.open && !f.film).length
  // until everything asked for has come and nothing new was asked for a while
  while (Date.now() - t < 900000 && (Date.now() - last < 15000 || [...files.values()].some((f) => f.open && !f.film))) await sleep(1000)
  // really ready: the last picture or model is there, and the programs are made
  await page.waitForFunction(() => window.__made, { timeout: 300000, polling: 500 }).catch(() => {})
  const made = (await page.evaluate(() => window.__made)) ?? NaN
  const ready = Math.max((last - t) / 1000, made)
  const l = [...files.values()].filter((f) => !f.film)
  const times = new Map()
  for (const f of l) times.set(f.name, [...(times.get(f.name) ?? []), f.host])
  const twice = [...times].filter(([, h]) => new Set(h).size > 1)
  const left = l.filter((f) => f.open).length
  const hosts = {}
  for (const f of l) hosts[f.host] = (hosts[f.host] ?? 0) + 1
  const row = `| ${process.env.NAME || base} | ${tier} | ${enter.toFixed(1)} s | ${atDoor} MB | ${openAtDoor} | ${((last - t) / 1000).toFixed(1)} s | ${made.toFixed(1)} s | ${ready.toFixed(1)} s | ${mb()} MB | ${times.size} | ${twice.length} | ${left} |`
  console.log(`   asked: ${JSON.stringify(hosts)}; at two hosts: ${twice.slice(0, 5).map(([n]) => n).join(', ')}; broken off: ${off.length} ${off.slice(0, 4).join(' | ')}`)
  const head = '| what | quality | "Enter" | over the line by then | still on their way | last picture or model | programs made | really ready | over the line | files | at two hosts | never came |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n'
  console.log(head + row)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${head}${row}\n`)
  if (process.env.NAME === 'branch' && (twice.length || left || openAtDoor)) process.exitCode = 1
} finally {
  await browser.close()
}
