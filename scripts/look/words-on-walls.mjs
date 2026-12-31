/**
 * The running text on the walls in every language: in a column as wide as the English one and in letters as large. Measured from what is drawn.
 *   node scripts/look/words-on-walls.mjs <base> [outDir: the drawn sheets]
 */
import fs from 'node:fs'
import { open, sleep } from './browser.mjs'
import { blind } from './store-blind.mjs'

const [base, out = 'out/walls'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const ids = [...fs.readFileSync('src/museum/i18n/languages.ts', 'utf8').matchAll(/\{ id: '(\w+)'/g)].map((m) => m[1])
// against the English all others are measured
ids.sort((a, b) => (b === 'en') - (a === 'en'))
const browser = await open(['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
let bad = 0
const english = {}
async function look(lang) {
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(blind)
  await page.evaluateOnNewDocument(() => {
    window.__drawn = new Map()
    const real = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, room) {
      if (this.canvas.isConnected === false && this.canvas.width * this.canvas.height > 3e5) {
        if (!window.__drawn.has(this.canvas)) window.__drawn.set(this.canvas, [])
        window.__drawn.get(this.canvas).push({ text, x: Math.round(x), y, wide: this.measureText(text).width, px: parseFloat(/([\d.]+)px/.exec(this.font)[1]), font: this.font })
      }
      return room === undefined ? real.call(this, text, x, y) : real.call(this, text, x, y, room)
    }
  })
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&quality=low&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  // the sheets are known by the texture that wears them
  await page.waitForFunction(() => {
    const names = new Set()
    window.__museum?.scene?.traverse((o) => [o.material].flat().forEach((m) => m?.map?.name && names.add(m.map.name)))
    return names.has('title-wall') && names.has('welcome') && [...names].some((n) => n.startsWith('infographic-'))
  }, { timeout: 240000, polling: 500 })
  await sleep(1000)
  const sheets = await page.evaluate(() => {
    const found = new Map()
    window.__museum.scene.traverse((o) => [o.material].flat().forEach((m) => { if (/^(title-wall|welcome|infographic-)/.test(m?.map?.name ?? '')) found.set(m.map.name, m.map.image) }))
    return [...found].map(([name, cv]) => {
      // the running text: the most lines in one font that begin at one place
      const kinds = {}
      for (const t of window.__drawn.get(cv) ?? []) (kinds[`${t.font}|${t.x}`] ??= []).push(t)
      const text = Object.values(kinds).filter((l) => /^400|^(normal )?[\d.]+px/.test(l[0].font) && !/Cormorant/.test(l[0].font)).sort((a, b) => b.length - a.length || b[0].text.length - a[0].text.length)[0] ?? []
      const small = document.createElement('canvas')
      small.width = Math.min(1000, cv.width)
      small.height = Math.round((cv.height * small.width) / cv.width)
      const g = small.getContext('2d')
      g.fillStyle = '#ece3d2'
      g.fillRect(0, 0, small.width, small.height)
      g.drawImage(cv, 0, 0, small.width, small.height)
      return { name, lines: text.length, wide: Math.max(0, ...text.map((t) => t.wide)) / cv.width, px: (text[0]?.px ?? 0) / cv.height, low: Math.max(0, ...text.map((t) => t.y)) / cv.height, png: small.toDataURL('image/png') }
    })
  })
  await page.close()
  for (const { png, ...r } of sheets) {
    fs.writeFileSync(`${out}/${r.name}-${lang}.png`, Buffer.from(png.split(',')[1], 'base64'))
    if (lang === 'en') english[r.name] = r
    const e = english[r.name]
    const ok = r.lines > 1 && r.wide <= (/^info/.test(r.name) ? 0.87 : e.wide * 1.12) && r.px >= e.px * (r.name === 'title-wall' ? 0.95 : 0.8) && r.low <= 1
    if (!ok) bad++
    console.log(`${ok ? 'ok   ' : 'WRONG'} ${lang.padEnd(3)} ${r.name}: ${r.lines} lines, the widest ${(100 * r.wide).toFixed(0)} % of the sheet (English ${(100 * e.wide).toFixed(0)}), letters ${((100 * r.px) / e.px).toFixed(0)} % of the English size, the last line at ${(100 * r.low).toFixed(0)} % of the height`)
  }
}
try {
  await look(ids.shift())
  await Promise.all([0, 1, 2].map(async () => { while (ids.length) await look(ids.shift()) }))
} finally {
  await browser.close()
}
process.exit(bad ? 1 : 0)
