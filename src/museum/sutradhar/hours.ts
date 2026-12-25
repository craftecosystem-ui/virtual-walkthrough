/** Which of the hours of the day a visitor can choose. */
import { setting } from './settings'

export function offered<T extends { value: string }>(all: readonly T[]): readonly T[] {
  if (!setting('sky', 'hourChoice')) return []
  const only = setting('sky', 'hours')
  return only.length ? all.filter((o) => only.includes(o.value)) : all
}
