/**
 * Works out src/museum/navigation/sightTable.ts: which rooms can be seen from every square metre of the floor.
 *   npx tsx scripts/sight.ts
 */
import fs from 'node:fs'
import { SURFACES, WALLS, ZONES } from '../src/museum/config/layout'

/** Boxes that stop the eye: everything but glass. */
const BOXES = WALLS.filter((w) => w.kind !== 'glazing').map((w) => [...w.min, ...w.max])
type P = readonly [number, number, number]
let last = 0
/** Whether nothing stands between two points. The wall that stopped the ray before this one mostly stops this one too. */
export function clear(a: P, b: P): boolean {
  for (let n = -1; n < BOXES.length; n++) {
    const w = BOXES[n < 0 ? last : n]
    let lo = 0, hi = 1
    for (let k = 0; k < 3 && lo < hi; k++) {
      const d = b[k] - a[k]
      if (Math.abs(d) < 1e-9) {
        if (a[k] <= w[k] || a[k] >= w[k + 3]) lo = 2
        continue
      }
      const s = (w[k] - a[k]) / d, t = (w[k + 3] - a[k]) / d
      lo = Math.max(lo, Math.min(s, t))
      hi = Math.min(hi, Math.max(s, t))
    }
    if (lo < hi) {
      if (n >= 0) last = n
      return false
    }
  }
  return true
}
const inWall = (x: number, z: number) => BOXES.some((w) => w[1] < 1 && x > w[0] && x < w[3] && z > w[2] && z < w[5])

/** Places to look for in every room: all over its walls, and in its air, where things stand and hang. */
export const MARKS = new Map(ZONES.map((zone) => {
  const list: P[] = [], r = zone.rect
  for (const s of Object.values(SURFACES).filter((s) => s.zone === zone.id))
    for (let at = s.range[0] + 0.15; at < s.range[1]; at += 0.5)
      for (let y = 0.4; y < s.height; y += 0.9) list.push(s.runAxis === 'z' ? [s.face + s.normal[0] * 0.05, y, at] : [at, y, s.face + s.normal[1] * 0.05])
  for (let x = r.minX + 0.35; x < r.maxX; x += 1.1) for (let z = r.minZ + 0.35; z < r.maxZ; z += 1.1) for (let y = 0.3; y < zone.height; y += 1.4) list.push([x, y, z])
  return [zone.id, list] as const
}))
const EYES = [1.3, 1.62, 1.95]
const STEP = 0.5

export function table() {
  const minX = Math.floor(Math.min(...ZONES.map((z) => z.rect.minX))) - 1, maxX = Math.ceil(Math.max(...ZONES.map((z) => z.rect.maxX))) + 1
  const minZ = Math.floor(Math.min(...ZONES.map((z) => z.rect.minZ))) - 1, maxZ = Math.ceil(Math.max(...ZONES.map((z) => z.rect.maxZ))) + 1
  const nx = (maxX - minX) / STEP, nz = (maxZ - minZ) / STEP, seen = new Int32Array(nx * nz)
  const px = (i: number) => minX + (i + 0.5) * STEP, pz = (j: number) => minZ + (j + 0.5) * STEP
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = px(i), z = pz(j); if (inWall(x, z)) continue
    ZONES.forEach((zone, k) => {
      const r = zone.rect, here = x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ
      if (here || EYES.some((y) => MARKS.get(zone.id)!.some((m) => clear([x, y, z], m)))) seen[j * nx + i] |= 1 << k
    })
  }
  const sets: number[] = [], cells: string[] = [], reach = Math.round(1 / STEP)
  for (let j = 0; j < nz; j += 2) {
    let row = ''
    for (let i = 0; i < nx; i += 2) {
      let all = 0
      const own = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].filter(([a, b]) => seen[b * nx + a])
      if (own.length) for (let b = Math.max(0, j - reach); b < Math.min(nz, j + 2 + reach); b++) for (let a = Math.max(0, i - reach); a < Math.min(nx, i + 2 + reach); a++) {
        const s = seen[b * nx + a]; if ((s & ~all) && own.some(([c, d]) => clear([px(c), 1, pz(d)], [px(a), 1, pz(b)]))) all |= s
      }
      let n = 0; if (all) { n = sets.indexOf(all) + 1; if (!n) n = sets.push(all) }
      row += n.toString(36).padStart(2, '0')
    }
    cells.push(row)
  }
  return { minX, minZ, order: ZONES.map((z) => z.id), sets, cells }
}
export function written(): string {
  const t = table()
  return `/** Made by scripts/sight.ts from the walls (config/layout.ts); see sight.ts. */
import type { ZoneId } from '../config/layout'

export const MIN_X = ${t.minX}
export const MIN_Z = ${t.minZ}
/** The bits of a set, from the lowest. */
export const ORDER: readonly ZoneId[] = [${t.order.map((o) => `'${o}'`).join(', ')}]
export const SETS: readonly number[] = [${t.sets.join(', ')}]
/** Rows from north to south; two signs (base 36) a square metre: the number of its set, 00 where nobody can stand. */
export const CELLS: readonly string[] = [
${t.cells.map((c) => `  '${c}',`).join('\n')}
]
`
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/sight.ts')) fs.writeFileSync('src/museum/navigation/sightTable.ts', written())
