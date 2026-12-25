/**
 * What curators decide about single works without changing their records: whether and when each is shown, its place in
 * lists, what belongs with it, its frame. The same rules hold on the page (sutradhar/values.ts) and on the server (app/guide).
 */
import type { FrameStyle } from '../config/frames'
import type { SelectionKind } from '../state/store'
import type { Row } from './reach'
import { setting, settingIn } from './settings'

export const TYPE_OF = { artwork: 'artworks', exhibit: 'exhibits', infographic: 'infographics', video: 'videos', object: 'objects' } as const satisfies Record<SelectionKind, string>
type Type = (typeof TYPE_OF)[SelectionKind]
/** How a rule names a work: "artworks/shore-1". */
export const workOf = (kind: SelectionKind, id: string) => ({ work: { type: TYPE_OF[kind], id } })

/** The day at the museum, like 2027-01-31. */
export const dayNow = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

function isShown(rows: readonly Row[], type: Type, id: string, day: string): boolean {
  const at = { work: { type, id } }
  if (!settingIn(rows, 'works', 'shown', at)) return false
  const from = settingIn(rows, 'works', 'from', at)
  const until = settingIn(rows, 'works', 'until', at)
  return (!from || day >= from) && (!until || day <= until)
}
type Lists = Partial<Record<Type, { id: string; kind?: unknown }[]>>
/** Takes out, in place, what is not shown today. The record that carries the scene's own settings always stays. */
export function hideWorks(rows: readonly Row[], lists: Lists, day = dayNow()) {
  if (!rows.some((r) => /^works\.(shown|from|until)$/.test(r.key))) return
  for (const [type, list] of Object.entries(lists) as [Type, { id: string; kind?: unknown }[]][])
    for (let i = list.length - 1; i >= 0; i--) if (list[i].kind !== 'spectacle' && !isShown(rows, type, list[i].id, day)) list.splice(i, 1)
}
/** In the order the curators want; works without a place keep theirs. */
export function inOrder<T extends { id: string }>(rows: readonly Row[], type: Type, list: readonly T[]): T[] {
  const place = (x: T) => settingIn(rows, 'works', 'order', { work: { type, id: x.id } })
  return list.map((x) => [place(x), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)
}

const KIND_OF = Object.fromEntries(Object.entries(TYPE_OF).map(([k, t]) => [t, k])) as Record<string, SelectionKind>
/** The works a curator named as belonging with this one. What cannot be read is passed over. */
export const relatedTo = (kind: SelectionKind, id: string): { kind: SelectionKind; id: string }[] =>
  setting('works', 'related', workOf(kind, id)).flatMap((l) => {
    const [type, other] = l.trim().split('/')
    return KIND_OF[type] && other ? [{ kind: KIND_OF[type], id: other }] : []
  })

/** The frame of a picture as the curators want it: the same object while they want nothing. */
export function framed(style: FrameStyle, id: string, room?: string): FrameStyle {
  const at = { ...workOf('artwork', id), room }
  const frame = setting('works', 'frameWidth', at), mat = setting('works', 'matWidth', at), color = setting('works', 'frameColour', at)
  if (frame === 1 && mat === 1 && !color) return style
  // a colour is paint: brass and wood keep their own
  return { ...style, frameWidth: style.frameWidth * frame, matWidth: style.matWidth * mat, ...(color ? { color, material: style.material === 'none' ? 'none' : 'paint' } : {}) }
}
