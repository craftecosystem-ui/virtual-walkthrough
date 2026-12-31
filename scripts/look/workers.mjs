/**
 * Two kinds of worker asked for at the same moment, twenty times over, each time by a browser window that has nothing kept: does each answer as
 * itself? With the addresses the museum gives them (utils/ownWorkers.ts), and with those of the build, for comparison.
 *   node scripts/look/workers.mjs <base>
 */
import { open, sleep } from './browser.mjs'

const base = process.argv[2]
const browser = await open(['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
let bad = 0
try {
  const page = await browser.newPage()
  const found = new Set()
  await page.exposeFunction('__made', (u) => void found.add(u))
  await page.evaluateOnNewDocument(() => {
    const Plain = window.Worker
    window.Worker = class extends Plain { constructor(u, o) { super(u, o); window.__made(new URL(u, location.href).href) } }
  })
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&quality=low`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  for (let k = 0; k < 120 && found.size < 2; k++) await sleep(500)
  await sleep(3000)
  await page.close()
  const own = [...found].filter((u) => u.includes('#params='))
  console.log(`${own.length} kinds of worker:\n${own.map((u) => u.slice(0, 400)).join('\n')}`)
  const plain = own.map((u) => u.replace(/\?w=\w+/, ''))
  const files = own.map((u) => u.split('#')[0])
  const ask = async (addresses) => {
    const context = await browser.createBrowserContext()
    const p = await context.newPage()
    await p.goto(`${base}/robots.txt`)
    const said = await p.evaluate((all) => Promise.all(all.map((u) => new Promise((say) => {
      const w = new Worker(u) // the build makes them of the plain kind
      w.onmessage = (e) => (say(String(e.data)), w.terminate())
      w.onerror = (e) => say(`broke: ${e.message} ${e.filename}`)
      setTimeout(() => say('nothing'), 15000)
    }))), addresses)
    await context.close()
    return said
  }
  const names = []
  for (const u of own) names.push((await ask([u]))[0])
  console.log(`alone they say: ${names.join(', ')}`)
  const right = async (addresses) => {
    let n = 0
    for (let k = 0; k < 20; k++) if ((await ask(addresses)).every((s, i) => s === names[i])) n++
    return n
  }
  const [mine, theirs] = [await right(own), await right(plain)]
  const ok = own.length > 1 && new Set(names).size === names.length && new Set(files).size === files.length && names.every((n) => n.startsWith('ready: ')) && mine === 20
  if (!ok) bad++
  console.log(`${ok ? 'ok   ' : 'WRONG'} asked for together, each answers as itself ${mine} times of 20 (with the build's own addresses ${theirs} of 20)`)
} finally {
  await browser.close()
}
process.exit(bad ? 1 : 0)
