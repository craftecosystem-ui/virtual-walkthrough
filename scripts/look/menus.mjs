/**
 * On a phone every menu of the bar opens within the screen, also where a language runs from right to left and the bar stands at the left.
 *   node scripts/look/menus.mjs <base>
 */
import fs from 'node:fs'
import { open, sleep } from './browser.mjs'
import { blind } from './store-blind.mjs'

const base = process.argv[2]
fs.mkdirSync('out', { recursive: true })
const browser = await open(['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
let bad = 0
try {
  for (const [lang, WIDE, HIGH] of [['ur', 390, 844], ['ks', 390, 844], ['sd', 390, 844], ['hi', 390, 844], ['ur', 360, 640]]) {
    const page = await browser.newPage()
    await page.setViewport({ width: WIDE, height: HIGH, hasTouch: true, isMobile: true })
    await page.evaluateOnNewDocument(blind)
    await page.goto(`${base}/gallery?static&noanalytics&noarrival&autostart&quality=low&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 240000 })
    await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered', { timeout: 400000, polling: 250 })
    await sleep(1500)
    const count = await page.evaluate(() => {
      window.__menus = [...document.querySelectorAll('.ui-hud button[aria-haspopup="menu"], .ui-hud button.ui-share__btn')].filter((b) => b.offsetParent)
      return window.__menus.length
    })
    if (count < 3) bad++
    console.log(`${count < 3 ? 'WRONG' : 'ok   '} ${lang}, ${WIDE} wide: ${count} menus in the bar`)
    for (let k = 0; k < count; k++) {
      await page.evaluate((k) => window.__menus[k].click(), k)
      await sleep(600)
      const r = await page.evaluate((k) => {
        const m = window.__menus[k].parentElement.querySelector('.ui-quality__menu, .ui-share__pop')
        if (!m) return { name: window.__menus[k].ariaLabel, none: true }
        const b = m.getBoundingClientRect()
        // what is tapped has to be on top as well, not only on the screen
        const under = [...m.querySelectorAll('button, a, input')].filter((e) => { const q = e.getBoundingClientRect(), list = e.closest('.ui-tongues')?.getBoundingClientRect(); if (list && (q.top < list.top || q.bottom > list.bottom)) return false; return q.bottom > b.top && q.top < b.bottom && q.top < innerHeight && !m.contains(document.elementFromPoint(q.left + q.width / 2, Math.min(q.top + q.height / 2, innerHeight - 1))) }).length
        return { name: window.__menus[k].ariaLabel, box: [b.left, b.right, b.top, b.bottom].map(Math.round), under }
      }, k)
      const ok = !r.none && r.box[0] >= 0 && r.box[1] <= WIDE && r.box[2] >= 0 && r.box[3] <= HIGH && !r.under
      if (!ok) bad++
      await page.screenshot({ path: `out/menu-${lang}-${WIDE}-${k}.png` })
      console.log(`${ok ? 'ok   ' : 'WRONG'} ${lang}, ${WIDE} wide, "${r.name}": ${r.none ? 'no menu opened' : `from ${r.box[0]} to ${r.box[1]} across, ${r.box[2]} to ${r.box[3]} down${r.under ? `, ${r.under} of its buttons covered` : ''}`}`)
      await page.keyboard.press('Escape')
      await sleep(400)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
process.exit(bad ? 1 : 0)
