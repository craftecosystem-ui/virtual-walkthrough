import { BENCHES, BENCH_SIZE, WALLS, ZONES } from '../config/layout'
import { SCENE_OBJECTS } from '../config/objects'
import { translate, type Lang } from '../i18n/core'
import { zoneName } from '../i18n/zones'
import type { Box, Ground, Name, Solid } from './placeNames'

const PAD = 1.1
export const BOUNDS = {
  minX: Math.min(...WALLS.map((w) => w.min[0])) - PAD,
  maxX: Math.max(...WALLS.map((w) => w.max[0])) + PAD,
  minZ: Math.min(...WALLS.map((w) => w.min[2])) - PAD,
  maxZ: Math.max(...WALLS.map((w) => w.max[2])) + PAD,
}

export const PLAN_OBJECTS = SCENE_OBJECTS.filter((o) => o.footprint && !['tree', 'planter'].includes(o.kind))

const solid = (x0: number, y0: number, x1: number, y1: number): Solid => ({
  box: { x0, y0, x1, y1 },
  near: (x, y, by) => x >= x0 - by && x <= x1 + by && y >= y0 - by && y <= y1 + by,
})
const about = (x: number, y: number, w: number, h: number) => solid(x - w / 2, y - h / 2, x + w / 2, y + h / 2)

let ground: Ground | null = null
export function planGround(): Ground {
  if (ground) return ground
  const bounds: Box = { x0: BOUNDS.minX, y0: BOUNDS.minZ, x1: BOUNDS.maxX, y1: BOUNDS.maxZ }
  ground = {
    bounds,
    cell: 0.15,
    rooms: ZONES.map((z) => ({
      id: z.id,
      box: { x0: z.rect.minX, y0: z.rect.minZ, x1: z.rect.maxX, y1: z.rect.maxZ },
      has: (x: number, y: number) => x >= z.rect.minX && x <= z.rect.maxX && y >= z.rect.minZ && y <= z.rect.maxZ,
    })),
    walls: WALLS.filter((w) => w.collide !== false).map((w) => solid(w.min[0], w.min[2], w.max[0], w.max[2])),
    things: [
      ...BENCHES.map((b) => (b.along === 'x' ? about(b.x, b.z, BENCH_SIZE.length, BENCH_SIZE.depth) : about(b.x, b.z, BENCH_SIZE.depth, BENCH_SIZE.length))),
      ...PLAN_OBJECTS.map((o) => {
        const turn = (((o.rotationDeg ?? 0) % 180) + 180) % 180
        const [w, h] = o.footprint!
        return Math.abs(turn - 90) < 45 ? about(o.position[0], o.position[2], h, w) : about(o.position[0], o.position[2], w, h)
      }),
    ],
    taken: [{ x0: bounds.x0, y0: bounds.y0, x1: bounds.x0 + 2.6, y1: bounds.y0 + 3.2 }],
  }
  return ground
}

export function roomNames(lang: Lang): Name[] {
  return ZONES.map((z): Name => {
    const r = z.rect
    const cx = (r.minX + r.maxX) / 2
    const own = { room: z.id, text: zoneName(z.id, lang, true), at: [cx, (r.minZ + r.maxZ) / 2] as [number, number] }
    if (z.id.startsWith('gallery-'))
      return { room: z.id, text: translate(lang, 'map.gallery'), size: 0.72, at: [cx, r.minZ + 2.6], letter: { text: z.id.slice(-1).toUpperCase(), size: 2.3, word: -1.75, base: 0.35 } }
    if (z.id === 'passage') return { ...own, vertical: true, size: 0.85 }
    if (z.id === 'reception') return { ...own, vertical: true, size: 0.7 }
    if (z.id === 'reveal') return { ...own, size: 0.8, at: [cx, r.minZ + 1.05] }
    return { ...own, size: 1.3 }
  })
}
