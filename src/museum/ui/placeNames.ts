export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface Solid {
  box: Box
  near: (x: number, y: number, by: number) => boolean
}

export interface Room {
  id: string
  box: Box
  has: (x: number, y: number) => boolean
  open?: boolean
}

export interface Ground {
  bounds: Box
  cell: number
  rooms: Room[]
  walls: Solid[]
  things: Solid[]
  taken: Box[]
}

export interface Name {
  room: string
  text: string
  size: number
  at: [number, number]
  vertical?: boolean
  letter?: { text: string; size: number; word: number; base: number }
  /** The smallest part of its size it may take where nothing larger is clear of the walls; half without this. */
  least?: number
}

export interface Place {
  room: string
  lines: string[]
  size: number
  x: number
  y: number
  vertical: boolean
  boxes: Box[]
  lead?: [number, number, number, number]
  touches: boolean
}

export const LINE = 1.25
const PAD = 0.8
const SMALLEST = 0.75
const LAST = 0.5
const STEP = 0.05
const BROKEN = 0.1
const AWAY = 0.02
const OVER_THINGS = 0.12

/** The names as large as the curators want them. Where that finds no place a name may shrink as far as it could without their wish. */
export const lettered = (names: Name[], letters: number): Name[] => (letters === 1 ? names : names.map((n) => ({ ...n, size: n.size * letters, least: LAST / Math.max(1, letters) })))

const steps = (from: number, to: number) => Array.from({ length: Math.round((from - to) / STEP) + 1 }, (_, i) => from - i * STEP)
const meets = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

export function waysToBreak(text: string): string[][] {
  const words = text.split(' ')
  return [[text], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])]
}

const hullOf = (boxes: Box[]): Box => ({ x0: Math.min(...boxes.map((b) => b.x0)), x1: Math.max(...boxes.map((b) => b.x1)), y0: boxes[0].y0, y1: boxes[boxes.length - 1].y1 })
const extent = (boxes: Box[]) => [Math.max(...boxes.map((b) => b.x1 - b.x0)), Math.max(...boxes.map((b) => b.y1 - b.y0))]

export function boxesOf(name: Name, wide: number[], size: number, x: number, y: number, vertical: boolean, pad = PAD): Box[] {
  if (name.letter) {
    const { size: big, word, base } = name.letter
    const half = ((wide[0] + pad) * size) / 2
    return [
      { x0: x - half, x1: x + half, y0: y + word - size, y1: y + word + 0.35 * size },
      { x0: x - 0.4 * big, x1: x + 0.4 * big, y0: y + base - 0.75 * big, y1: y + base + 0.05 * big },
    ]
  }
  return wide.map((w, i) => {
    const half = ((w + pad) * size) / 2
    const top = (i - wide.length / 2) * LINE * size
    const bottom = top + LINE * size
    return vertical ? { x0: x + top, x1: x + bottom, y0: y - half, y1: y + half } : { x0: x - half, x1: x + half, y0: y + top, y1: y + bottom }
  })
}

function raster(ground: Ground) {
  const { bounds, cell, rooms, walls, things } = ground
  const nx = Math.ceil((bounds.x1 - bounds.x0) / cell)
  const ny = Math.ceil((bounds.y1 - bounds.y0) / cell)
  const each = (box: Box, by: number, f: (i: number, x: number, y: number) => void) => {
    const i0 = Math.max(0, Math.floor((box.x0 - by - bounds.x0) / cell))
    const i1 = Math.min(nx - 1, Math.ceil((box.x1 + by - bounds.x0) / cell))
    const j0 = Math.max(0, Math.floor((box.y0 - by - bounds.y0) / cell))
    const j1 = Math.min(ny - 1, Math.ceil((box.y1 + by - bounds.y0) / cell))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i, bounds.x0 + (i + 0.5) * cell, bounds.y0 + (j + 0.5) * cell)
  }
  const owner = new Int16Array(nx * ny)
  rooms.forEach((r, n) =>
    each(r.box, 0, (i, x, y) => {
      if (!owner[i] && r.has(x, y)) owner[i] = n + 1
    }),
  )
  const mark = (solids: Solid[], by: number) => {
    const m = new Uint8Array(nx * ny)
    for (const s of solids)
      each(s.box, by, (i, x, y) => {
        if (s.near(x, y, by)) m[i] = 1
      })
    return m
  }
  const wall = mark(walls, cell * 0.71)
  const thing = mark(things, 0)
  const sums = (is: (i: number) => boolean) => {
    const s = new Int32Array((nx + 1) * (ny + 1))
    for (let j = 0; j < ny; j++) {
      let row = 0
      for (let i = 0; i < nx; i++) {
        if (is(j * nx + i)) row++
        s[(j + 1) * (nx + 1) + i + 1] = s[j * (nx + 1) + i + 1] + row
      }
    }
    return (b: Box): [number, number] => {
      const i0 = Math.floor((b.x0 - bounds.x0) / cell)
      const i1 = Math.ceil((b.x1 - bounds.x0) / cell)
      const j0 = Math.floor((b.y0 - bounds.y0) / cell)
      const j1 = Math.ceil((b.y1 - bounds.y0) / cell)
      if (i0 < 0 || j0 < 0 || i1 > nx || j1 > ny) return [Infinity, 1]
      const at = (i: number, j: number) => s[j * (nx + 1) + i]
      return [at(i1, j1) - at(i0, j1) - at(i1, j0) + at(i0, j0), Math.max(1, (i1 - i0) * (j1 - j0))]
    }
  }
  const covered = sums((i) => !!thing[i])
  const closed = (i: number) => !!owner[i] && !rooms[owner[i] - 1].open
  const own = new Map<number, ReturnType<typeof sums>>()
  return {
    each,
    inRoom: (n: number) => {
      const known = own.get(n) ?? sums((i) => owner[i] !== n + 1 || !!wall[i])
      own.set(n, known)
      return known
    },
    outdoors: sums((i) => !!wall[i] || closed(i)),
    overThings: (boxes: Box[]) => {
      let on = 0
      let all = 0
      for (const b of boxes) {
        const [n, of] = covered(b)
        on += n
        all += of
      }
      return on / all
    },
    foreign: (x: number, y: number, n: number) => {
      const i = Math.floor((y - bounds.y0) / cell) * nx + Math.floor((x - bounds.x0) / cell)
      return closed(i) && owner[i] !== n + 1
    },
  }
}

type Raster = ReturnType<typeof raster>
const rasters = new WeakMap<Ground, Raster>()

export function placeNames(ground: Ground, names: Name[], measure: (line: string, name: Name) => number): Place[] {
  let r = rasters.get(ground)
  if (!r) rasters.set(ground, (r = raster(ground)))
  const { each, inRoom, outdoors, overThings, foreign } = r
  const { cell, bounds } = ground
  const taken = [...ground.taken]
  const free = (boxes: Box[], bad: (b: Box) => [number, number]) => boxes.every((b) => bad(b)[0] === 0 && !taken.some((t) => meets(t, b)))

  const inside = (name: Name, n: number, vertical: boolean, from: number, to: number): Place | null => {
    const bad = inRoom(n)
    const spots: [number, number][] = [name.at]
    const { x0, x1, y0, y1 } = ground.rooms[n].box
    for (let y = y0; y <= y1; y += 2 * cell) for (let x = x0; x <= x1; x += 2 * cell) spots.push([x, y])
    let best: Place | null = null
    let most = -Infinity
    for (const lines of name.letter ? [[name.text]] : waysToBreak(name.text)) {
      const wide = lines.map((l) => measure(l, name))
      for (const k of steps(from, to)) {
        const top = k - (lines.length - 1) * BROKEN
        if (top <= most + 1e-9) break
        const size = name.size * k
        // larger than the room itself: no spot in it can be clear of the walls
        const [far, tall] = extent(boxesOf(name, wide, size, 0, 0, vertical))
        if (far > x1 - x0 + 2 * cell || tall > y1 - y0 + 2 * cell) continue
        for (const [x, y] of spots) {
          let score = top - (AWAY * Math.hypot(x - name.at[0], y - name.at[1])) / name.size
          if (score <= most) continue
          const boxes = boxesOf(name, wide, size, x, y, vertical)
          if (!free(boxes, bad)) continue
          score -= OVER_THINGS * overThings(boxes)
          if (score <= most) continue
          most = score
          best = { room: name.room, lines, size, x, y, vertical, boxes, touches: false }
        }
      }
    }
    return best
  }

  const outside = (name: Name, n: number): Place | null => {
    if (name.letter) return null
    const own = inRoom(n)
    const deep: [number, number][] = []
    for (const by of [name.size / 2, cell]) {
      let i = 0
      each(ground.rooms[n].box, 0, (_, x, y) => {
        if (i++ % 5 === 0 && own({ x0: x - by, x1: x + by, y0: y - by, y1: y + by })[0] === 0) deep.push([x, y])
      })
      if (deep.length) break
    }
    if (!deep.length) return null
    const around = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    for (const [x, y] of deep) {
      around.x0 = Math.min(around.x0, x)
      around.x1 = Math.max(around.x1, x)
      around.y0 = Math.min(around.y0, y)
      around.y1 = Math.max(around.y1, y)
    }
    const step = Math.max(2 * cell, name.size / 2)
    for (const k of [1, 0.9, 0.8]) {
      const size = name.size * k
      let best: Place | null = null
      let least = Infinity
      for (const lines of waysToBreak(name.text)) {
        const wide = lines.map((l) => measure(l, name))
        const more = (lines.length - 1) * name.size * 0.5
        const [far, tall] = extent([boxesOf(name, wide, size, 0, 0, false)].map(hullOf))
        for (let y = bounds.y0; y <= bounds.y1; y += step)
          for (let x = bounds.x0; x <= bounds.x1; x += step) {
            // no line into the room can be shorter than the way to the nearest edge of it: too far already
            const nearest = Math.hypot(Math.max(0, around.x0 - x - far / 2, x - far / 2 - around.x1), Math.max(0, around.y0 - y - tall / 2, y - tall / 2 - around.y1))
            if (nearest + more >= least + 1e-6) continue
            const boxes = boxesOf(name, wide, size, x, y, false)
            if (!free(boxes, outdoors)) continue
            const hull = hullOf(boxes)
            const edge = (p: [number, number]): [number, number] => [Math.max(hull.x0, Math.min(hull.x1, p[0])), Math.max(hull.y0, Math.min(hull.y1, p[1]))]
            let to = deep[0]
            let gap = Infinity
            for (const p of deep) {
              const e = edge(p)
              const d = Math.hypot(p[0] - e[0], p[1] - e[1]) + 0.25 * Math.hypot(p[0] - name.at[0], p[1] - name.at[1])
              if (d < gap) {
                gap = d
                to = p
              }
            }
            let cost = gap + more
            if (cost >= least) continue
            const start = edge(to)
            const parts = Math.max(1, Math.ceil(Math.hypot(to[0] - start[0], to[1] - start[1]) / cell))
            let crosses = false
            for (let i = 0; i <= parts; i++) {
              const px = start[0] + ((to[0] - start[0]) * i) / parts
              const py = start[1] + ((to[1] - start[1]) * i) / parts
              if (taken.some((t) => px > t.x0 && px < t.x1 && py > t.y0 && py < t.y1)) crosses = true
              if (foreign(px, py, n)) cost += 4 * cell
            }
            if (crosses || cost >= least) continue
            least = cost
            best = { room: name.room, lines, size, x, y, vertical: false, boxes, lead: [...start, ...to], touches: false }
          }
      }
      if (best) return best
    }
    return null
  }

  const done = new Map<string, Place>()
  const keep = (p: Place) => {
    done.set(p.room, p)
    taken.push(...p.boxes)
  }
  const waiting: [Name, number][] = []
  for (const name of [...names.filter((x) => x.letter), ...names.filter((x) => !x.letter)]) {
    const n = ground.rooms.findIndex((x) => x.id === name.room)
    if (n < 0) continue
    const p = inside(name, n, !!name.vertical, 1, SMALLEST)
    if (p) keep(p)
    else waiting.push([name, n])
  }
  for (const [name, n] of waiting) {
    const way = !!name.vertical
    const p =
      outside(name, n) ??
      (name.letter ? null : inside(name, n, !way, 1, SMALLEST)) ??
      inside(name, n, way, SMALLEST - STEP, name.least ?? LAST) ??
      (name.letter ? null : inside(name, n, !way, SMALLEST - STEP, name.least ?? LAST))
    if (p) keep(p)
    else {
      const [x, y] = name.at
      keep({ room: name.room, lines: [name.text], size: name.size, x, y, vertical: way, boxes: boxesOf(name, [measure(name.text, name)], name.size, x, y, way), touches: true })
    }
  }
  return names.flatMap((name) => done.get(name.room) ?? [])
}
