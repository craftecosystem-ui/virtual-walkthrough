/**
 * In which rooms each large file is seen, and so in what order the files are fetched: what is seen from where the visitor stands comes first,
 * then the nearest rooms. The opening screen counts them, and "Enter without waiting" waits for the first ones alone.
 */
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { SURFACES, ZONES, ZONE_VISIBILITY, zoneAt, type ZoneId } from '../config/layout'
import { SCENE_OBJECTS } from '../config/objects'
import { seenFrom } from '../navigation/sight'
import { visitor } from '../state/visitor'
import { underway } from './underway'

const rooms = new Map<string, Set<ZoneId>>()
const bare = (url: string) => url.split('?')[0]

type Kind = 'work' | 'model' | 'cloth'
/** Every file the rooms ask for by itself, with its address in this quality (`copy`: the reduced copy of a work). Remembers the rooms. */
export function filesOfRooms(copy: (url: string) => string | null): { url: string; kind: Kind }[] {
  rooms.clear()
  const list = new Map<string, Kind>()
  const put = (kind: Kind, url: string | undefined, zone: string | undefined, at = url) => {
    if (!url || !at || !zone) return
    if (!list.has(url)) list.set(url, kind)
    if (!rooms.has(bare(at))) rooms.set(bare(at), new Set())
    rooms.get(bare(at))!.add(zone as ZoneId)
  }
  for (const a of ARTWORKS) if (a.image) put('work', a.image, SURFACES[a.placement.surface]?.zone ?? 'reveal', copy(a.image) ?? a.image)
  for (const e of EXHIBITS) put('model', e.model, SURFACES[e.placement.surface]?.zone ?? 'reveal')
  for (const o of SCENE_OBJECTS) {
    if (o.kind !== 'splat') put('model', o.model, o.zone)
    for (const p of [o.props?.image, o.props?.images]) if (typeof p === 'string') for (const u of p.split(',')) put('cloth', u.trim(), o.zone)
  }
  return [...list].map(([url, kind]) => ({ url, kind })).sort((a, b) => rank(a.kind === 'work' ? (copy(a.url) ?? a.url) : a.url) - rank(b.kind === 'work' ? (copy(b.url) ?? b.url) : b.url))
}

/** 0: seen from where the visitor stands, or nobody knows where it is seen; else farther rooms later. */
export function rank(url: string, x = visitor.x, z = visitor.z): number {
  const in_ = rooms.get(bare(url))
  if (!in_) return 0
  const here = zoneAt(x, z)?.id
  const seen = seenFrom(x, z) ?? new Set(here ? ZONE_VISIBILITY[here] : [])
  let least = Infinity
  for (const id of in_) {
    if (seen.has(id)) return 0
    const r = ZONES.find((q) => q.id === id)?.rect
    if (r) least = Math.min(least, 1 + Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ)))
  }
  return least
}

/** Where the visitor waits to go (navigation/whole.ts): what is seen from there comes next too. */
export const wanted: { at: { x: number; z: number } | null } = { at: null }
export const nextRank = (url: string) => Math.min(rank(url), wanted.at ? rank(url, wanted.at.x, wanted.at.z) : Infinity)

/** Nothing that is seen from where the visitor stands is still on its way. */
export const nearIsHere = () => ![...underway.now.keys()].some((u) => rank(u) === 0)

/** How many files of this room are still on their way. One that is fetched a second time, as a work's full picture, is here already. */
export function missingIn(room: string): number {
  let n = 0
  for (const u of underway.now.keys()) if (!underway.done.has(u) && rooms.get(u)?.has(room as ZoneId)) n++
  return n
}

/** How many of the rooms' files are here, of how many: all, or only those seen from the first place. */
export function tally(near: boolean): { here: number; of: number } {
  let here = 0, of = 0
  for (const u of rooms.keys()) {
    if (near && rank(u) !== 0) continue
    of++
    if (underway.done.has(u)) here++
  }
  return { here, of }
}
