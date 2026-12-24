/** The newer words laid over the older ones, text by text: a room may have a new description and keep its name. */
export function over<T>(first: T | undefined, newer: unknown): T {
  if (newer === undefined) return first as T
  if (!first || typeof first !== 'object' || typeof newer !== 'object' || newer === null) return newer as T
  const out = (Array.isArray(first) ? [...(first as unknown[])] : { ...first }) as Record<string, unknown>
  for (const [k, v] of Object.entries(newer)) out[k] = over(out[k], v)
  return out as T
}
