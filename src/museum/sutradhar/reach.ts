/**
 * Where a value holds, and which of several is the nearest. No imports: a museum has this file, and reach.cases.json, byte for byte.
 *
 * A scope is one place and then conditions, in this order: "museum", "room:hall;hour:night;quality:low".
 *   place       *  |  museum  |  exhibition:<id>  |  room:<id>  |  work:<type>/<id>
 *   conditions  lang:<id>  hour:<id>  quality:<id>
 * A work goes before its room, a room before the exhibition, that before the museum, and that before all museums. In the same
 * place more conditions go first: a language counts 4, an hour 2, a level of quality 1. What cannot be read is passed over.
 */
export interface At { exhibition?: string | null; room?: string | null; work?: { type: string; id: string } | null; lang?: string | null; hour?: string | null; quality?: string | null }
export interface Row { scope: string; key: string; json: unknown }

const ID = '[A-Za-z0-9][A-Za-z0-9_.-]{0,99}'
const SCOPE = new RegExp(`^(?:(\\*)|(museum)|exhibition:(${ID})|room:(${ID})|work:(${ID}/${ID}))(?:;lang:(${ID}))?(?:;hour:(${ID}))?(?:;quality:(${ID}))?$`)

export const isScope = (scope: string) => SCOPE.test(scope)
/** The place a scope names, with its conditions; null: it cannot be read. */
export function readScope(scope: string): At | null {
  const m = SCOPE.exec(scope)
  if (!m) return null
  const [, , , exhibition, room, work, lang, hour, quality] = m, cut = work?.indexOf('/')
  return { ...(exhibition ? { exhibition } : {}), ...(room ? { room } : {}), ...(work ? { work: { type: work.slice(0, cut), id: work.slice(cut! + 1) } } : {}), ...(lang ? { lang } : {}), ...(hour ? { hour } : {}), ...(quality ? { quality } : {}) }
}
/** How near a scope is to where one stands; -1: it does not hold there. */
export function nearness(scope: string, at: At): number {
  const m = SCOPE.exec(scope)
  if (!m) return -1
  const [, , museum, exhibition, room, work, lang, hour, quality] = m
  if ((exhibition && exhibition !== at.exhibition) || (room && room !== at.room) || (work && (!at.work || work !== `${at.work.type}/${at.work.id}`))) return -1
  if ((lang && lang !== at.lang) || (hour && hour !== at.hour) || (quality && quality !== at.quality)) return -1
  return (work ? 32 : room ? 24 : exhibition ? 16 : museum ? 8 : 0) + (lang ? 4 : 0) + (hour ? 2 : 0) + (quality ? 1 : 0)
}
/** The row that holds for a key where one stands; undefined: nobody has set it, and the museum's own value holds. */
export function nearest<R extends Row>(rows: readonly R[], key: string, at: At): R | undefined {
  let best: R | undefined, near = -1
  for (const r of rows) {
    if (r.key !== key || r.json === undefined || r.json === null) continue
    const n = nearness(r.scope, at)
    if (n > near) { best = r; near = n }
  }
  return best
}
