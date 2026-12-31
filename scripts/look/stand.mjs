/**
 * Does one stay where one is? The visitor walks away and turns, the quality is changed (a new canvas), then the graphics are taken away and given
 * back: every picture of the museum drawn from then on, those that make it ready among them, is taken from where the visitor stands and looks.
 *   node scripts/look/stand.mjs <base> [from] [to]
 */
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', from = 'low', to = 'medium'] = process.argv.slice(2)
let wrong = 0
const browser = await open()
try {
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => {
    window.__drawn = []
    // each canvas hands its renderer over here (App.tsx): from then on it is known from where it draws the museum
    const watch = (m) => {
      let real = m.gl
      Object.defineProperty(m, 'gl', {
        configurable: true,
        enumerable: true,
        get: () => real,
        set(gl) {
          real = gl
          const render = gl.render
          gl.render = function (scene, camera) {
            if (scene === m.scene && camera.isPerspectiveCamera) {
              const e = camera.matrixWorld.elements
              window.__drawn.push([e[12], e[14], (Math.atan2(e[8], e[10]) * 180) / Math.PI, (Math.asin(Math.max(-1, Math.min(1, -e[9]))) * 180) / Math.PI])
            }
            return render.apply(this, arguments)
          }
        },
      })
    }
    let museum
    Object.defineProperty(window, '__museum', { configurable: true, get: () => museum, set: (m) => watch((museum = m)) })
  })
  await enter(page, base, from, '&vr=1')
  const start = await page.evaluate(() => [window.__museum.visitor.x, window.__museum.visitor.z])
  await page.evaluate(() => window.__museum.teleport(-6, -8, 250, -6))
  await sleep(1500)
  await page.keyboard.down('w')
  await sleep(1200)
  await page.keyboard.up('w')
  await sleep(4000)
  const stands = () => page.evaluate(() => { const v = window.__museum.visitor; return [v.x, v.z, (v.yaw * 180) / Math.PI, (v.pitch * 180) / Math.PI] })
  const was = await stands()
  const far = Math.hypot(was[0] - start[0], was[1] - start[1])
  console.log(`   the visitor stands at ${was.map((n) => n.toFixed(2)).join(' ')}, ${far.toFixed(1)} m from the entrance`)
  const off = (p) => Math.max(Math.hypot(p[0] - was[0], p[1] - was[1]), Math.abs(((((p[2] - was[2]) % 360) + 540) % 360) - 180) / 10, Math.abs(p[3] - was[3]) / 10)
  const judge = async (what) => {
    const [drawn, now] = [await page.evaluate(() => window.__drawn), await stands()]
    const bad = drawn.filter((p) => !(off(p) < 0.02))
    const ok = far > 5 && drawn.length > 0 && !bad.length && off(now) < 0.02
    if (!ok) wrong = 1
    console.log(`${ok ? '   right' : 'WRONG'}: ${what}: ${bad.length} of ${drawn.length} pictures from elsewhere${bad.length ? `, the first from ${bad[0].map((n) => n.toFixed(2)).join(' ')}` : ''}; the visitor at ${now.map((n) => n.toFixed(2)).join(' ')}`)
  }

  await page.evaluate((to) => { window.__drawn.length = 0; window.__old = window.__museum.gl; window.__museum.store.getState().setQuality(to) }, to)
  await page.waitForFunction(() => window.__museum.gl !== window.__old && window.__museum.store.getState().sceneCompiled, { timeout: 400000, polling: 300 })
  await sleep(5000)
  await judge(`quality ${from} to ${to}`)

  await page.evaluate(() => window.__museum.gl.forceContextLoss())
  await sleep(1000)
  await page.evaluate(() => { window.__drawn.length = 0; window.__museum.gl.forceContextRestore() })
  await sleep(15000)
  await judge('the graphics lost and given back')
} finally {
  await browser.close()
}
process.exit(wrong)
