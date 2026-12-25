export const LINE = 1.25
const ROOM = 0.8
const SMALLEST = 0.6
const STEP = 0.05
const WORTH_BREAKING = 0.1

export interface RoomNameFit {
  lines: string[]
  size: number
}

export function fitRoomName(
  text: string,
  size: number,
  holds: (top: number, bottom: number, width: number) => boolean,
  measure: (line: string) => number,
): RoomNameFit {
  const words = text.split(' ')
  const ways = [[text], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])]
  let best: RoomNameFit | null = null
  let most = 0
  for (const lines of ways) {
    const wide = lines.map(measure)
    for (let n = 0; 1 - n * STEP >= SMALLEST - 1e-9; n++) {
      const k = 1 - n * STEP
      if (best && k < most + (best.lines.length < lines.length ? WORTH_BREAKING : STEP) - 1e-9) break
      const s = size * k
      const top = (-lines.length * LINE * s) / 2
      if (!wide.every((w, i) => holds(top + i * LINE * s, top + (i + 1) * LINE * s, (w + ROOM) * s))) continue
      best = { lines, size: s }
      most = k
      break
    }
    if (most === 1) break
  }
  return best ?? { lines: [text], size }
}
