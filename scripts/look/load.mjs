/**
 * What is downloaded before the doors open, and what still arrives afterwards?
 *   node scripts/look/load.mjs <base> [tier] [megabits a second]
 */
import { open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', tier = 'medium', mbps] = process.argv.slice(2)
const browser = await open()
try {
  const page = await browser.newPage()
  const cdp = await page.createCDPSession()
  await cdp.send('Network.enable')
  if (mbps) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: mbps * 125000, uploadThroughput: 1e6 })
  const started = Date.now()
  const at = () => ((Date.now() - started) / 1000).toFixed(1)
  const paths = new Map()
  const sums = {}
  const late = []
  let door = false
  // what the service worker hands over counts as nothing on the wire, so the files' own sizes are added up
  const sizes = new Map()
  cdp.on('Network.responseReceived', (e) => {
    const h = Object.entries(e.response.headers).find(([k]) => k.toLowerCase() === 'content-length')
    sizes.set(e.requestId, Number(h?.[1] ?? 0))
  })
  cdp.on('Network.requestWillBeSent', (e) => paths.set(e.requestId, new URL(e.request.url).pathname))
  cdp.on('Network.loadingFinished', (e) => {
    const url = paths.get(e.requestId) ?? ''
    const kind = /^\/(models|artworks|videos|_next)\//.exec(url)?.[1] ?? 'other'
    if (door) {
      if (kind === 'models' || kind === 'artworks') late.push(`${url} ${at()} s`)
      return
    }
    sums[kind] ??= { files: 0, mb: 0 }
    sums[kind].files++
    sums[kind].mb += (sizes.get(e.requestId) || e.encodedDataLength) / 1e6
  })
  await page.goto(`${base}/gallery?static&noanalytics&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  let said = ''
  for (;;) {
    const s = await page.evaluate(() => ({
      phase: window.__museum?.store.getState().phase,
      text: `${document.querySelector('.ui-progress__label')?.textContent} ${document.querySelector('.ui-progress__pct')?.textContent}`,
    }))
    if (s.text !== said) console.log(`  ${at()} s  ${s.text}`)
    said = s.text
    if ((s.phase && s.phase !== 'loading') || Date.now() - started > 120000) break
    await sleep(1000)
  }
  door = true
  const list = Object.entries(sums).map(([k, v]) => `${k} ${v.files} files ${v.mb.toFixed(1)} MB`)
  console.log(`${tier}${mbps ? ` at ${mbps} Mbit/s` : ''}: door open after ${at()} s; by then ${list.join(', ')}`)
  await sleep(15000)
  console.log(`models and artworks that came after the door: ${late.length}`, late.slice(0, 5).join('; '))
} finally {
  await browser.close()
}
