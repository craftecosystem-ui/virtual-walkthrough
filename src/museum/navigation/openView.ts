/**
 * What the walls leave open to an eye, and whether a box can be seen through it. No doors are listed: a doorway is where
 * no wall stands. Seen from above, the corners of the walls divide the view round the eye into sectors, and within one of
 * them a wall stands in the way over its whole width or not at all. So a box is out of sight if in every sector it reaches
 * into some wall stands nearer than it and as high as it needs. The answer is exact in the plan; lintels and ceilings are
 * left out of it, so that it may keep something that cannot be seen, and never leaves out something that can.
 */
export interface Blocker { minX: number; maxX: number; minZ: number; maxZ: number; top: number }
export interface Box extends Blocker { bottom?: number }

const TURN = Math.PI * 2
/** Within a sector, this far from its edges, so that a ray does not graze a corner. */
const IN = 1e-7

/** How far along the ray from (x, z) towards (dx, dz) the box begins; Infinity if the ray misses it, 0 from inside. */
function entry(b: Blocker, x: number, z: number, dx: number, dz: number): number {
  let lo = 0, hi = Infinity
  for (let k = 0; k < 2; k++) {
    const d = k ? dz : dx, o = k ? z : x, a = k ? b.minZ : b.minX, c = k ? b.maxZ : b.maxX
    if (Math.abs(d) < 1e-12) {
      if (o < a || o > c) return Infinity
      continue
    }
    const s = (a - o) / d, t = (c - o) / d
    lo = Math.max(lo, Math.min(s, t))
    hi = Math.min(hi, Math.max(s, t))
  }
  return lo <= hi ? lo : Infinity
}
const inside = (b: Blocker, x: number, z: number) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ
const corners = (b: Blocker) => [b.minX, b.minZ, b.maxX, b.minZ, b.maxX, b.maxZ, b.minX, b.maxZ]
const angle = (dx: number, dz: number) => (Math.atan2(dz, dx) + TURN) % TURN

/** The view from one place: tells of a box whether it can be seen. Walls lower than the eye do not count. */
export function viewFrom(walls: readonly Blocker[], x: number, y: number, z: number): (box: Box) => boolean {
  const near = walls.filter((w) => w.top > y && !inside(w, x, z))
  const cuts: number[] = [0, TURN]
  for (const w of near) for (let c = corners(w), i = 0; i < 8; i += 2) cuts.push(angle(c[i] - x, c[i + 1] - z))
  cuts.sort((a, b) => a - b)
  const edges = cuts.filter((a, i) => !i || a - cuts[i - 1] > IN * 4)
  // the walls standing in each sector
  const stand = edges.slice(1).map((to, i) => {
    const m = (edges[i] + to) / 2, dx = Math.cos(m), dz = Math.sin(m)
    return near.filter((w) => entry(w, x, z, dx, dz) < Infinity)
  })
  /** Whether a wall hides the box along this ray. */
  const hides = (w: Blocker, box: Box, a: number) => {
    const dx = Math.cos(a), dz = Math.sin(a), at = entry(w, x, z, dx, dz), there = entry(box, x, z, dx, dz)
    // beside the box's very corner the ray may miss it: nothing of it to hide there
    return there === Infinity || (at <= there && (box.top - y) * at <= (w.top - y) * there)
  }
  return (box) => {
    if (inside(box, x, z)) return true
    const c = corners(box), first = angle(c[0] - x, c[1] - z), marks: number[] = []
    let lo = 0, hi = 0
    for (let i = 0; i < 8; i += 2) {
      let d = angle(c[i] - x, c[i + 1] - z) - first
      if (d > Math.PI) d -= TURN
      if (d < -Math.PI) d += TURN
      marks.push(d)
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    // the parts of the view between the box's own corners and those of the walls, once round if need be
    for (let s = 0; s < stand.length; s++) for (const turn of [-TURN, 0, TURN]) {
      const from = Math.max(edges[s] - first + turn, lo), to = Math.min(edges[s + 1] - first + turn, hi)
      if (to - from <= IN * 4) continue
      const at = [from, ...marks.filter((m) => m > from && m < to), to].sort((a, b) => a - b)
      for (let i = 1; i < at.length; i++) {
        if (at[i] - at[i - 1] <= IN * 4) continue
        const rays = [at[i - 1] + IN, (at[i - 1] + at[i]) / 2, at[i] - IN].map((a) => a + first)
        if (!stand[s].some((w) => rays.every((a) => hides(w, box, a)))) return true
      }
    }
    return false
  }
}
