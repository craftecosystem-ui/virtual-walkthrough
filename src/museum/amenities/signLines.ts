/**
 * How the names on a signpost are set: all of one sign in one size, a long name in two lines, and only a name that is still
 * too long for the smallest size in its short form (`zone.*.short`). No drawing here, so that it can be tested without a canvas.
 */
export interface SignName {
  full: string
  short: string
}
export interface SignRow {
  lines: string[]
  size: number
}

/** Down to here a sign gets smaller as a whole; two lines fit into a row from TWO on. */
export const LOW = 0.62
const TWO = 0.8

/** A name broken at the space that leaves both lines as equal as they can be; null for a single word. */
function inTwo(name: string, width: (s: string) => number): string[] | null {
  const words = name.split(' ')
  let best: string[] | null = null
  let least = Infinity
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    const w = Math.max(...two.map(width))
    if (w < least) {
      least = w
      best = two
    }
  }
  return best
}

/** `width` measures a text set in one pixel, `room` is the width of a row, `px` the size the names would like to have. */
export function signRows(names: SignName[], width: (s: string) => number, room: number, px: number): SignRow[] {
  const set = (name: string, k: number): SignRow | null => {
    const size = px * k
    const fits = (lines: string[]) => lines.every((l) => width(l) * size <= room)
    if (fits([name])) return { lines: [name], size }
    const two = k <= TWO ? inTwo(name, width) : null
    return two && fits(two) ? { lines: two, size } : null
  }
  for (let step = 0; ; step++) {
    const k = Math.max(LOW, 1 - step * 0.04)
    const rows = names.map((n) => set(n.full, k))
    if (rows.every((r) => r !== null)) return rows
    if (k === LOW) break
  }
  return names.map(({ full, short }) => {
    const row = set(full, LOW) ?? set(short, LOW)
    if (row) return row
    const lines = inTwo(short, width) ?? [short]
    return { lines, size: Math.min(px * LOW, room / Math.max(...lines.map(width))) }
  })
}
