/** Which of `n` names, in `cols` columns, a key leads to from the `i`th; a letter leads to the next English name that begins with it. */
export function stepTo(key: string, i: number, cols: number, names: readonly string[]): number | null {
  const n = names.length, by = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } as Record<string, number>)[key]
  if (by) { const to = i + by; return to >= 0 && to < n ? to : Math.abs(by) === 1 ? (to + n) % n : i }
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
  if (!/^[a-z]$/i.test(key)) return null
  for (let k = 1; k <= n; k++) if (names[(i + k) % n].toLowerCase().startsWith(key.toLowerCase())) return (i + k) % n
  return null
}
