/**
 * The line "works still coming" and its button to go in at once, beside everything else that can stand in the picture at that moment:
 * nothing may lie over it, it stays inside the window, and the button takes a click. In four languages, laptop and phone sizes.
 *   node scripts/look/notice.mjs <address> [--langs=en,ta] [--name=new] [--on=laptop|phone]     pictures: out/notice-<name>-<language>-<size>.png
 * The museum has to be built with a store (files.json, see slow.mjs), or no room is ever waited for, and with an address for the live
 * gallery (NEXT_PUBLIC_SUPABASE_URL and _ANON_KEY, any words will do), or there is no invitation.
 */
import fs from 'node:fs'
import { open, sleep } from './browser.mjs'
import { slow } from './slow.mjs'

const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d
const base = process.argv[2]
const name = opt('name', 'new')
const LAPTOP = [[640, 360], [1024, 768], [1366, 768], [1536, 695], [1920, 1080]]
const PHONE = [[390, 844], [844, 390], [360, 640]]
fs.mkdirSync('out', { recursive: true })
let bad = 0

const look = (page) => page.evaluate(() => {
  const el = document.querySelector('.ui-coming'), go = document.querySelector('.ui-coming__go')
  if (!el || !go) return { gone: true }
  const b = el.getBoundingClientRect(), g = go.getBoundingClientRect()
  const over = [...document.querySelectorAll('.live-invite, .live-toast, .live-panel, .ui-hint.is-visible, .ui-hud__title, .ui-hud__actions, .ui-map, .ui-joy, .ui-prompt.is-visible, .ui-tour, .ui-trail-toast.is-visible, .ui-sw-toast')]
    .filter((o) => { const r = o.getBoundingClientRect(); return r.width && getComputedStyle(o).visibility !== 'hidden' && r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1 }).map((o) => o.className.split(' ')[0])
  const spots = [[0.5, 0.5], [0.08, 0.5], [0.92, 0.5], [0.5, 0.15], [0.5, 0.85]]
  const free = spots.every(([x, y]) => go.contains(document.elementFromPoint(g.left + g.width * x, g.top + g.height * y)))
  return { over, free, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, at: [b.left, b.top, b.width, b.height].map(Math.round), x: g.left + g.width / 2, y: g.top + g.height / 2, text: el.querySelector('.ui-coming__line').textContent }
})

for (const lang of opt('langs', 'en,ta,ml,ur').split(',')) for (const phone of [false, true].filter((p) => opt('on', p ? 'phone' : 'laptop') === (p ? 'phone' : 'laptop'))) {
  const sizes = phone ? PHONE : LAPTOP
  const door = await slow('3', base)
  const browser = await open(['--mute-audio', ...door.args])
  try {
    const page = await browser.newPage()
    const size = ([width, height]) => page.setViewport({ width, height, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone })
    await size(sizes[0])
    await page.setBypassServiceWorker(true)
    await page.goto(`${base}/gallery?noanalytics&noarrival&quality=low&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
    await page.waitForFunction(() => window.__museum?.store.getState().phase === 'ready' || document.querySelector('.ui-entry__enter'), { timeout: 420000, polling: 250 })
    await page.evaluate(() => {
      // a press is only counted here, until the last one
      window.__pressed = 0
      document.addEventListener('click', (e) => { if (!window.__let && e.target.closest?.('.ui-coming__go, .live-invite, .ui-hint')) { if (e.target.closest('.ui-coming__go')) window.__pressed++; e.stopImmediatePropagation(); e.preventDefault() } }, true)
      document.querySelector('.ui-entry__enter').click()
    })
    await page.waitForFunction(() => window.__museum.store.getState().phase === 'entered', { timeout: 20000 })
    await page.evaluate(() => { location.hash = 'zone=reveal' })
    await page.waitForSelector('.ui-coming__go', { timeout: 30000 }).catch(async () => {
      throw new Error(`no room was held: ${JSON.stringify(await page.evaluate(() => { const { held, visitor: v } = window.__museum; return { held: held?.room, at: [v.x, v.z], says: document.querySelector('.ui-coming')?.textContent } }))}`)
    })
    // from here on nothing more arrives, so that every size can be looked at
    door.change(0.05)
    await page.waitForSelector('.live-invite', { timeout: 60000 }).catch(() => { bad = 1; console.log('WRONG', lang, 'no invitation came: nothing to compare with') })
    for (const s of sizes) {
      await size(s); await sleep(900)
      for (const more of ['', 'hint', 'hint and message']) {
        await page.evaluate((more) => {
          document.querySelectorAll('[data-check]').forEach((e) => e.remove())
          const root = document.querySelector('.ui-root'), hint = document.querySelector('.ui-hint')
          hint?.classList.toggle('is-visible', !!more)
          if (/message/.test(more)) root.insertAdjacentHTML('beforeend', '<div data-check class="live-toasts"><div class="live-toast ui-panel">A visitor has joined the tour</div></div>')
        }, more)
        await sleep(900)
        const r = await look(page)
        if (!(await page.$('.live-invite'))) { bad = 1; console.log('WRONG', lang, 'the invitation is gone: nothing to compare with') }
        let pressed = false
        if (!r.gone) {
          const before = await page.evaluate(() => window.__pressed)
          if (phone) await page.touchscreen.tap(r.x, r.y); else await page.mouse.click(r.x, r.y)
          await sleep(150)
          pressed = (await page.evaluate(() => window.__pressed)) > before
        }
        const ok = !r.gone && !r.over.length && r.free && r.inside && pressed
        if (!ok) bad = 1
        console.log(`${ok ? 'ok   ' : 'WRONG'} ${name} ${lang} ${s.join('x')}${phone ? ' phone' : ''}${more ? `, with ${more}` : ''}: ${r.gone ? 'the line is gone' : `at ${r.at}${r.over.length ? `, under or over ${r.over.join(', ')}` : ''}${r.free ? '' : ', button covered'}${r.inside ? '' : ', outside the window'}${pressed ? '' : ', button takes no click'}`}`)
        if (more !== 'hint') await page.screenshot({ path: `out/notice-${name}-${lang}-${s.join('x')}${more ? '-more' : ''}.png` })
      }
    }
    // when the line goes, the invitation is there again
    const back = await page.evaluate(() => {
      const el = document.querySelector('.ui-coming'), was = el?.className, i = document.querySelector('.live-invite')
      if (el) el.className = ''
      const is = !!i && getComputedStyle(i).visibility === 'visible' && i.getBoundingClientRect().width > 0
      if (el) el.className = was
      return is
    })
    if (!back) bad = 1
    console.log(`${back ? 'ok   ' : 'WRONG'} ${name} ${lang}${phone ? ' phone' : ''}: the invitation ${back ? 'comes back' : 'does not come back'} when the line goes`)
    // and once in earnest: one goes there
    const r = await look(page)
    if (!r.gone) {
      await page.evaluate(() => { window.__let = true })
      if (phone) await page.touchscreen.tap(r.x, r.y); else await page.mouse.click(r.x, r.y)
      const went = await page.waitForFunction(() => window.__museum.visitor.z < -15, { timeout: 15000 }).then(() => true, () => false)
      if (!went) bad = 1
      console.log(`${went ? 'ok   ' : 'WRONG'} ${name} ${lang}${phone ? ' phone' : ''}: pressed in earnest, one ${went ? 'stands in the Craft Court' : 'goes nowhere'}`)
    }
  } catch (e) { bad = 1; console.log('WRONG', name, lang, phone ? 'phone' : 'laptop', e.message.slice(0, 200)) } finally { await browser.close(); door.close() }
}
console.log(bad ? 'something is wrong' : 'all good')
process.exit(bad)
