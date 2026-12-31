/**
 * The museum with the keyboard alone: a work opened with a key takes the focus and gives it back, Tab stays within "Examine closely",
 * and one can look up and down.   node scripts/look/keys.mjs <base>
 */
import fs from 'node:fs'
import sharp from 'sharp'
import { open, sleep } from './browser.mjs'
import { blind } from './store-blind.mjs'

const base = process.argv[2]
const browser = await open(['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
let bad = 0
let shots = 0
fs.mkdirSync('out', { recursive: true })
const ok = (is, what) => { if (!is) bad++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`) }
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  await page.evaluateOnNewDocument(blind)
  await page.goto(`${base}/gallery?static&noanalytics&noarrival&autostart&quality=low&lang=en`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 400000, polling: 250 })
  const has = () => page.evaluate(() => {
    const a = document.activeElement
    return { panel: !!document.querySelector('.ui-info.is-open'), inside: !!a?.closest('.ui-info'), body: !a || a === document.body, on: a?.getAttribute('aria-label') ?? a?.tagName, dz: !!a?.closest('.dz-root'), dzOpen: !!document.querySelector('.dz-root') }
  })
  // before works in Gallery A, B and the atrium, until a work is close by
  let near = null, spot = null
  for (const [x, z, yaw] of [[-8.6, -8, 270], [-8.6, -12, 270], [8.6, -8, 90], [-8.6, -5, 270]]) {
    spot = [x, z, yaw]
    await page.evaluate((v) => { document.activeElement?.blur(); window.__museum.teleport(...v) }, spot)
    await sleep(1500)
    near = await page.evaluate(() => window.__museum.store.getState().nearby)
    if (near?.kind === 'artwork') break
  }
  ok(near, `a work is close by: ${near?.title}`)
  for (const key of ['e', 'Enter']) {
    await page.keyboard.press(key)
    await sleep(700)
    let a = await has()
    ok(a.panel && a.inside, `${key} with the focus nowhere: the panel is open and has the focus (on "${a.on}")`)
    await page.keyboard.press('Escape')
    await sleep(700)
    a = await has()
    ok(!a.panel && a.body, `closed: the keys belong to the walk again (focus on ${a.on})`)
  }
  await page.evaluate(() => document.querySelector('.ui-map__zone').focus())
  const room = (await has()).on
  await page.keyboard.press('e')
  await sleep(700)
  ok((await has()).inside, 'E with the focus on the map: the panel has it')
  await page.keyboard.press('Escape')
  await sleep(700)
  const back = await has()
  ok(back.on === room, `closed: it is back on "${room}" (${back.on})`)

  // from room to room with the map: there the keys belong to the walk, Enter opens the work close by, and the room is said aloud
  const usual = await page.evaluate(() => window.__museum.store.getState().reducedMotion)
  for (const calm of [false, true]) {
    const to = await page.evaluate((calm) => {
      window.__museum.store.setState({ reducedMotion: calm })
      window.__museum.teleport(0, 18.6, 0)
      const z = [...document.querySelectorAll('.ui-map__zone')].find((z) => /display a/i.test(z.getAttribute('aria-label')))
      z.focus()
      return z.getAttribute('aria-label')
    }, calm)
    await sleep(1500)
    // the work close by is said soon after
    const saying = page.waitForFunction(() => /display a/i.test(document.querySelector('.ui-sr-only[role=status]')?.textContent ?? '') && document.querySelector('.ui-sr-only[role=status]').textContent, { timeout: 20000, polling: 50 }).then((h) => h.jsonValue()).catch(() => '')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__museum.visitor.z < 0, { timeout: 20000 }).catch(() => {})
    await sleep(700)
    const there = await has()
    ok(there.body && (await page.evaluate(() => window.__museum.visitor.z < 0)), `${to}${calm ? ', with less motion' : ''}: one is there and the keys belong to the walk (focus on ${there.on})`)
    const said = await saying
    ok(said, `the room is said aloud: "${said}"`)
    for (const key of ['Enter', 'e']) {
      await page.evaluate((v) => window.__museum.teleport(...v), spot)
      await sleep(1500)
      await page.keyboard.press(key)
      await sleep(900)
      const p = await has()
      ok(p.panel && p.inside, `${key} opens the work close by and its panel has the focus (on "${p.on}")`)
      await page.keyboard.press('Escape')
      await sleep(900)
      ok((await has()).body, 'closed: the keys belong to the walk again')
    }
  }
  await page.evaluate((v) => window.__museum.store.setState({ reducedMotion: v }), usual)

  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('e')
  await sleep(700)
  const examine = await page.evaluate(() => { const b = [...document.querySelectorAll('.ui-info button')].find((b) => /examine/i.test(b.textContent)); b?.focus(); b?.click(); return !!b })
  ok(examine, 'the panel offers "Examine closely"')
  await page.waitForFunction(() => document.querySelector('.dz-root'), { timeout: 30000 }).catch(() => {})
  await sleep(3000)
  const stops = []
  for (let k = 0; k < 24; k++) {
    if (k < 12) await page.keyboard.press('Tab')
    else { await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift') }
    stops.push(await has())
  }
  ok(stops.every((s) => s.dz), `24 times Tab, forward and back, all within the picture${stops.every((s) => s.dz) ? '' : `; outside: ${stops.filter((s) => !s.dz).map((s) => s.on).join(', ')}`}`)
  await page.keyboard.press('Escape')
  await sleep(1000)
  const after = await has()
  ok(!after.dzOpen && after.inside, `Escape closes it and the focus is back in the panel (on "${after.on}")`)
  await page.keyboard.press('Escape')
  await sleep(700)

  // the carved block in 3D
  const block = await page.evaluate(async () => {
    const s = window.__museum.store.getState()
    document.activeElement?.blur()
    const id = 'block-01'
    window.__see = true // this one's picture is looked at
    s.select(null)
    s.inspect(id)
    return id
  })
  await page.waitForSelector('.inspect-root canvas', { timeout: 60000 })
  await sleep(12000)
  const held = () => page.evaluate(() => { const a = document.activeElement; return { on: a?.textContent?.slice(0, 30), inside: !!a?.closest('.inspect-root') } })
  ok((await held()).inside, `the carved block (${block}) is open and has the focus (on "${(await held()).on}")`)
  let all = true
  for (let k = 0; k < 10; k++) { await page.keyboard.press('Tab'); all &&= (await held()).inside }
  ok(all, '10 times Tab, all within the block\'s window')
  // without the arrows it would stand still, as with reduced motion
  await page.keyboard.press('ArrowUp')
  await sleep(2500)
  const picture = async () => [...(await sharp(await (await page.$('.inspect-canvas canvas')).screenshot({ path: `out/block-${++shots}.png` })).resize(96, 96).removeAlpha().raw().toBuffer())]
  const differ = (a, b) => a.reduce((n, v, k) => n + Math.abs(v - b[k]), 0) / a.length
  // it swings out, slowly without a graphics chip
  let [one, two] = [await picture(), (await sleep(700), await picture())]
  for (let k = 0; k < 40 && differ(one, two) > 0.1; k++) [one, two] = [two, (await sleep(700), await picture())]
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight')
  await sleep(4000)
  const turned = await picture()
  ok(differ(two, turned) > 3 * Math.max(0.2, differ(one, two)), `the arrows turn it: ${differ(one, two).toFixed(2)} at rest, ${differ(two, turned).toFixed(2)} after four times "right"`)
  await page.keyboard.press('Escape')
  await sleep(700)

  // Escape from a menu of the bar goes back to its button
  for (const menu of ['.ui-time', '.ui-quality:not(.ui-time)']) {
    await page.evaluate((m) => { const b = document.querySelector(`${m} button`); b.focus(); b.click() }, menu)
    await sleep(300)
    await page.keyboard.press('Escape')
    await sleep(200)
    ok(await page.evaluate((m) => document.activeElement === document.querySelector(`${m} button`) && !document.querySelector(`${m} [role="menu"]`), menu), `Escape closes the menu ${menu} and the focus is on its button`)
  }

  await page.evaluate(() => document.activeElement?.blur())
  const pitch = () => page.evaluate(() => (window.__museum.visitor.pitch * 180) / Math.PI)
  const hold = async (key) => { await page.keyboard.down(key); await sleep(1200); await page.keyboard.up(key); await sleep(1200); return pitch() }
  const p0 = await pitch(), up = await hold('PageUp'), down = await hold('PageDown')
  ok(up > p0 + 3 && down < up - 3, `PageUp looks up, PageDown down: ${[p0, up, down].map((p) => p.toFixed(0)).join(', ')} degrees`)
  await page.keyboard.press('h')
  await sleep(700)
  ok(await page.evaluate(() => /PageUp/.test(document.querySelector('.ui-help')?.textContent ?? document.body.textContent)), 'the help names the keys')

  // less motion: no film starts by itself
  const calm = await browser.newPage()
  await calm.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await calm.evaluateOnNewDocument(blind)
  await calm.evaluateOnNewDocument(() => {
    window.__films = []
    const make = document.createElement.bind(document)
    document.createElement = (...a) => { const e = make(...a); if (String(a[0]).toLowerCase() === 'video') window.__films.push(e); return e }
  })
  await calm.goto(`${base}/gallery?static&noanalytics&noarrival&autostart&quality=low&lang=en`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await calm.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 400000, polling: 250 })
  await sleep(6000)
  const films = () => calm.evaluate(() => [window.__films.length, window.__films.filter((f) => !f.paused).length])
  const [there, going] = await films()
  ok(there > 0 && going === 0, `with less motion none of ${there} films plays by itself (${going} do)`)
  await calm.evaluate(() => window.dispatchEvent(new CustomEvent('museum:video_toggle', { detail: { id: 'welcome-film' } })))
  await sleep(4000)
  ok((await films())[1] === 1, 'one started by the visitor plays on')
} finally {
  await browser.close()
}
process.exit(bad ? 1 : 0)
