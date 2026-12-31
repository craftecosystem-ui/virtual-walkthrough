/**
 * The museum opened twenty times, each time by a browser window that has nothing kept: does every worker answer as the kind it was asked for?
 * With the addresses the museum gives its workers (utils/ownWorkers.ts), and with those of the build, for comparison.
 *   node scripts/look/workers.mjs <base>
 */
import { open, sleep } from './browser.mjs'
import { blind } from './store-blind.mjs'

const base = process.argv[2]
const TIMES = 20
const browser = await open(['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

/** One opening: for each worker what it was asked for (what stands behind the #) and what it says it is. */
async function opening(asBuilt) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  await page.evaluateOnNewDocument(blind)
  await page.evaluateOnNewDocument((asBuilt) => {
    window.__workers = []
    const Plain = window.Worker
    window.Worker = class extends Plain {
      constructor(address, options) {
        const u = String(address)
        super(asBuilt ? u.replace(/\?w=\w+/, '') : u, options)
        const one = { asked: u.split('#')[1] ?? u, file: u.split('#')[0], says: '', at: Math.round(performance.now()) }
        window.__workers.push(one)
        this.addEventListener('message', (e) => { if (/^ready: /.test(e.data)) one.says ||= e.data.slice(7) })
      }
    }
  }, asBuilt)
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&quality=low`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  let all = []
  for (let k = 0; k < 40; k++) {
    await sleep(500)
    all = await page.evaluate(() => window.__workers)
    if (new Set(all.map((w) => w.asked)).size > 1 && all.every((w) => w.says)) break
  }
  await context.close()
  return all
}

try {
  const results = []
  for (const asBuilt of [false, true]) {
    let right = 0
    const wrong = []
    for (let k = 0; k < TIMES; k++) {
      const all = await opening(asBuilt)
      // a kind is one thing asked for: all of a kind say one name, and no two kinds the same
      const kinds = Map.groupBy(all, (w) => w.asked)
      const names = [...kinds.values()].map((ws) => new Set(ws.map((w) => w.says)))
      const good = kinds.size > 1 && names.every((n) => n.size === 1 && ![...n].includes('')) && new Set(names.flatMap((n) => [...n])).size === kinds.size
      if (good) right++
      else wrong.push(all.map((w) => `${w.asked.length}: ${w.says || 'nothing'}`).join(', '))
      if (!k) console.log(`${asBuilt ? 'addresses of the build' : 'own addresses'}: ${all.map((w) => `${w.says || 'nothing'} (asked at ${w.at} ms)`).join(', ')}`)
    }
    results.push(right)
    for (const w of wrong.slice(0, 5)) console.log(`   not as asked: ${w}`)
  }
  const ok = results[0] === TIMES
  console.log(`${ok ? 'ok   ' : 'WRONG'} each worker is what it was asked for in ${results[0]} openings of ${TIMES} (with the build's own addresses in ${results[1]} of ${TIMES})`)
  if (!ok) process.exitCode = 1
} finally {
  await browser.close()
}
