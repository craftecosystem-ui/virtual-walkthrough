/** The names of the rooms. Safe on the server: it does not bring the works along. */
import { ZONES, type ZoneId } from '../config/layout'
import { inWords, translate, type Lang } from './core'
import type { DictKey } from './en'
import { setting } from '../sutradhar/settings'

export function zoneName(id: ZoneId | string, lang: Lang, short = false): string {
  const own = short ? setting('rooms', 'short', { room: String(id), lang }) : setting('rooms', 'name', { room: String(id), lang })
  if (own) return own
  const key = `zone.${id}${short ? '.short' : ''}`
  const v = translate(lang, key as DictKey)
  if (v !== key) return v
  // Zone without a dictionary entry: use the layout's English name.
  const z = ZONES.find((x) => x.id === id)
  const name = short ? z?.short : z?.name
  return name ? inWords(lang, name) : String(id)
}
