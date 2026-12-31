/**
 * Are the rooms the same pictures as before? Those of way-in.mjs, its first two rounds: before against after, and before against
 * itself, which says how much two visits to the same museum differ anyway.
 *   node scripts/look/same.mjs <before dir> <after dir>
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const [before, after] = process.argv.slice(2)
const read = async (f) => (await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }))
async function differ(a, b) {
  const [x, y] = await Promise.all([read(a), read(b)])
  if (x.data.length !== y.data.length) return { mean: 255, share: 100 }
  let sum = 0, off = 0
  for (let k = 0; k < x.data.length; k += 3) {
    const d = Math.max(Math.abs(x.data[k] - y.data[k]), Math.abs(x.data[k + 1] - y.data[k + 1]), Math.abs(x.data[k + 2] - y.data[k + 2]))
    sum += d
    if (d > 12) off++
  }
  return { mean: (3 * sum) / x.data.length, share: (300 * off) / x.data.length }
}
const say = (d) => `${d.mean.toFixed(2)} of 255, ${d.share.toFixed(2)} % of the picture seen to differ`
let bad = 0
for (const f of fs.readdirSync(before).filter((f) => f.endsWith('-1.png'))) {
  const again = path.join(before, f.replace('-1.png', '-2.png'))
  const own = fs.existsSync(again) ? await differ(path.join(before, f), again) : { mean: 0, share: 0 }
  const now = await differ(path.join(before, f), path.join(after, f))
  const ok = now.share <= own.share * 1.5 + 0.5
  if (!ok) bad++
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${f.replace('-1.png', '')}: before and after ${say(now)}; before twice ${say(own)}`)
}
process.exit(bad ? 1 : 0)
