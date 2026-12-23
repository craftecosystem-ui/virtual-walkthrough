/**
 * Looks round every room for patches that flicker as a whole: two surfaces in the same place, which no edge
 * smoothing cures. (Fine edges flicker too, but only a pixel wide.) Pictures of the finds go to <outDir>.
 *   node scripts/look/sweep.mjs <base> <outDir> [tier] [name]
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { enter, open, sleep } from './browser.mjs'

const [base = 'http://localhost:3000', out = 'out', tier = 'medium', name = 'here'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const SPOTS = {
  atrium: [0, 15],
  reception: [0, 5],
  passage: [0, -8],
  'gallery-a': [-6, -8],
  'gallery-b': [6, -8],
  'craft-court': [0, -26],
  'gallery-d-south': [-20, -8],
  'gallery-d-north': [-20, -26],
  theatre: [-13, 9],
  'workshop-west': [15, 10],
  'workshop-east': [24, 10],
  courtyard: [20.6, -17],
  library: [-7, 4.5],
  shop: [7, 4.5],
}
const browser = await open()
let finds = 0
try {
  const page = await browser.newPage()
  await enter(page, base, tier, '&vr=1')
  await page.addStyleTag({ content: '*{visibility:hidden!important}canvas{visibility:visible!important}' })
  await page.evaluate(() => window.__museum.store.getState().setA11y({ reducedMotion: true }))
  await sleep(4000)
  for (const [spot, at] of Object.entries(SPOTS)) {
    // a spot inside a piece of furniture: the visitor is pushed out of it, and stands there from then on
    await page.evaluate((x, z) => window.__museum.teleport(x, z, 0, 0), ...at)
    await sleep(3000)
    const [x, z] = await page.evaluate(() => [window.__museum.visitor.x, window.__museum.visitor.z])
    for (const pitch of [35, -12])
      for (const yaw of [10, 100, 190, 280]) {
        const shots = []
        let width = 0
        for (let k = 0; k < 4; k++) {
          await page.evaluate(
            async (...v) => {
              window.__museum.teleport(...v)
              for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
            },
            x,
            z,
            yaw + k * 0.0068,
            pitch,
          )
          if (!k) await sleep(1500)
          const { data, info } = await sharp(await page.screenshot({ type: 'png' })).greyscale().raw().toBuffer({ resolveWithObject: true })
          shots.push(data)
          width = info.width
        }
        const [a, b, c, d] = shots
        const hot = Uint8Array.from(a, (_, i) => (Math.abs(a[i] - 2 * b[i] + c[i]) > 8 || Math.abs(b[i] - 2 * c[i] + d[i]) > 8 ? 1 : 0))
        // a patch: most of the 9 x 9 pixels round a hot one are hot as well
        const patch = Buffer.alloc(hot.length)
        let n = 0
        for (let i = 4 * width; i < hot.length - 4 * width; i++) {
          if (!hot[i]) continue
          let near = 0
          for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) near += hot[i + v * width + u]
          if (near > 40) {
            patch[i] = 255
            n++
          }
        }
        const share = (100 * n) / hot.length
        if (share < 0.01) continue
        finds++
        const file = `${name}-sweep-${spot}-${yaw}-${pitch}.jpg`
        console.log(`${name} ${spot} yaw ${yaw} pitch ${pitch}: ${share.toFixed(3)} % in patches  ${file}`)
        const rgb = Buffer.alloc(hot.length * 3)
        for (let i = 0; i < hot.length; i++) rgb.set(patch[i] ? [255, 0, 0] : [d[i], d[i], d[i]], i * 3)
        await sharp(rgb, { raw: { width, height: hot.length / width, channels: 3 } }).jpeg({ quality: 80 }).toFile(path.join(out, file))
      }
  }
  console.log(`${name} views with flickering patches: ${finds} of ${Object.keys(SPOTS).length * 8}`)
} finally {
  await browser.close()
}
