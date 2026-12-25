/**
 * What the public content reads from Sutradhar's tables in the shared database. Only reads, and only what is switched on:
 *
 *   SUTRADHAR_VALUES=1              the values this museum declares (src/museum/sutradhar/settings.ts), from `sd_values`
 *   SUTRADHAR_PREVIEW_SECRET=…      32 characters or more, the same in Sutradhar: `?preview=<token>` shows the drafts in `sd_changes`
 *
 * With neither, content is returned as it came, the same object, and no query is made.
 *
 * Token: `v1.<payload>.<signature>`, both base64url. Payload: JSON { m: museum, e: exhibition id, exp: seconds since 1970, at most
 * an hour ahead }. Signature: HMAC-SHA256 with the secret over `sutradhar-preview.v1.<payload>`.
 */
import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { nearest, readScope, type Row } from '../museum/sutradhar/reach'
import { cleanRows, LINES } from '../museum/sutradhar/settings'
import type { ContentDoc } from './contentStore'
import type { Queryable } from './db'
import { SITE } from '../site'
import { siteId } from './site'

type Rec = Record<string, unknown>
interface ChangeRow { type: string; item: string; path: string; after: unknown; op: string }

const sign = (secret: string, payload: string) => createHmac('sha256', secret).update(`sutradhar-preview.v1.${payload}`).digest()
export function tokenHolds(token: string, secret: string, want: { museum: string; exhibition: string }, now = Date.now()): boolean {
  const [v, payload, mark, more] = token.split('.')
  if (secret.length < 32 || token.length > 1000 || v !== 'v1' || !payload || !mark || more !== undefined) return false
  const given = Buffer.from(mark, 'base64url')
  const right = sign(secret, payload)
  if (given.length !== right.length || !timingSafeEqual(given, right)) return false
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Rec
    const left = Number(p.exp) - now / 1000
    return p.m === want.museum && p.e === want.exhibition && left > 0 && left <= 3600
  } catch {
    return false
  }
}

/* The paths and their meaning are Sutradhar's (src/server/museum/paths.ts and drafts.ts there). */
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor'])
function stepsOf(path: string): (string | number)[] | null {
  const out: (string | number)[] = []
  for (const part of path.split('.')) {
    const m = /^([^[\]]+)((?:\[\d{1,4}\])*)$/.exec(part)
    if (!m || FORBIDDEN.has(m[1])) return null
    out.push(m[1], ...[...m[2].matchAll(/\d+/g)].map((x) => Number(x[0])))
  }
  return out
}
/** A copy with the value in it, or without the place when `value` is undefined. A path that leads nowhere changes nothing. */
function put(item: Rec, path: string, value: unknown): Rec {
  const steps = stepsOf(path)
  if (!steps) return item
  const root = structuredClone(item)
  const way: Rec[] = []
  let x = root as Rec | unknown[]
  for (const [i, k] of steps.entries()) {
    if (Array.isArray(x) ? typeof k !== 'number' || k > x.length : typeof k === 'number') return item
    const o = x as Rec
    if (i === steps.length - 1) {
      if (value !== undefined) o[k] = value
      else if (Array.isArray(x)) x.splice(k as number, 1)
      else delete o[k]
      break
    }
    if (o[k] === undefined || o[k] === null) {
      if (value === undefined) return item
      o[k] = typeof steps[i + 1] === 'number' ? [] : {}
    }
    if (typeof o[k] !== 'object') return item
    way.push(o)
    x = o[k] as Rec
  }
  // what is left empty by taking something out goes too
  if (value === undefined) for (let i = way.length - 1; i >= 0; i--) {
    const child = way[i][steps[i]] as object
    if (Array.isArray(child) || Object.keys(child).length) break
    delete way[i][steps[i]]
  }
  return root
}
/** The record with its drafts in it; null: it goes away. */
export function withDrafts(id: string, item: Rec | null, changes: readonly ChangeRow[]): Rec | null {
  let now = item
  for (const c of changes) {
    if (c.op === 'delete') now = null
    else if (c.path === '') now = { ...(c.after as Rec), id }
    else if (now) now = put(now, c.path, c.op === 'unset' ? undefined : c.after)
  }
  return now
}

const LISTS = { artworks: 'artworks', exhibits: 'exhibits', infographics: 'infographics', videos: 'videos', objects: 'objects', makers: 'artisans' } as const
/** The drafts of a line: a path is a whole scope, never steps. */
function putValues(values: Row[], rows: readonly ChangeRow[]): Row[] {
  let now = values
  for (const { item: key, path: scope, op, after } of rows) {
    now = now.filter((r) => r.key !== key || r.scope.startsWith('*') || (op !== 'delete' && scope !== '' && r.scope !== scope))
    if (op === 'delete' || op === 'unset') continue
    now.push(...(scope === '' ? Object.entries((after ?? {}) as Rec) : [[scope, after] as const]).flatMap(([s, json]) => (s === 'id' ? [] : [{ scope: s, key, json }])))
  }
  return now
}
/** `doc` is this request's own. */
function putIn(doc: ContentDoc, rows: readonly ChangeRow[]) {
  const records = new Map<string, ChangeRow[]>()
  for (const r of rows) records.set(`${r.type}|${r.item}`, [...(records.get(`${r.type}|${r.item}`) ?? []), r])
  const lone = (was: unknown, l: ChangeRow[]): Rec => {
    const r = { ...withDrafts('', { ...(was as Rec) }, l) }
    delete r.id // one of its kind: the id is Sutradhar's
    return r
  }
  for (const l of records.values()) {
    const { type, item: id } = l[0]
    if (Object.hasOwn(LISTS, type)) {
      const list = (doc as unknown as Record<string, Rec[]>)[LISTS[type as keyof typeof LISTS]]
      const i = list.findIndex((x) => x.id === id)
      const next = withDrafts(id, list[i] ?? null, l)
      if (next) list.splice(i < 0 ? list.length : i, i < 0 ? 0 : 1, next)
      else if (i >= 0) list.splice(i, 1)
    } else if (type === 'introduction') doc.exhibition = lone(doc.exhibition, l)
    else if (type === 'welcome') doc.welcome = { title: '', body: '', ...lone(doc.welcome, l) }
    else if (type === 'tour') {
      const { stops } = lone({ stops: doc.tour ?? [] }, l)
      if (Array.isArray(stops) && stops.length) doc.tour = stops
      else delete doc.tour
    } else if (type === 'exhibitions' && doc.exhibitionMeta?.id === id) {
      const { title, subtitle, theme } = lone(doc.exhibitionMeta, l)
      Object.assign(doc.exhibitionMeta, { title: title ?? doc.exhibitionMeta.title, subtitle: subtitle ?? '', theme: theme ?? {} })
    }
  }
}

type Db = Queryable & { dialect: string }
const parsed = (db: Db, v: unknown) => (db.dialect === 'sqlite' && typeof v === 'string' ? (JSON.parse(v) as unknown) : v)
/** What is set for these lines, here and for every museum. Only their keys: others are not for visitors. */
async function rowsOf(db: Db, keys: string[]): Promise<Row[]> {
  const rows = await db.query<Row>(`SELECT scope, key, json FROM sd_values WHERE ((museum = $1 AND scope NOT LIKE '*%') OR (museum = '*' AND scope LIKE '*%')) AND key IN (${keys.map((_, i) => `$${i + 2}`).join(', ')}) ORDER BY key, scope`, [siteId(), ...keys])
  return rows.map((r) => ({ scope: r.scope, key: r.key, json: parsed(db, r.json) }))
}

export type Seen = ContentDoc & { values?: Row[]; preview?: 'drafts' | 'ended' }
export async function seenThrough(db: Db, url: URL, doc: ContentDoc, env: Record<string, string | undefined> = process.env): Promise<Seen> {
  const readValues = env.SUTRADHAR_VALUES === '1'
  const secret = env.SUTRADHAR_PREVIEW_SECRET ?? ''
  const token = secret ? url.searchParams.get('preview') : null
  if (!readValues && !token) return doc
  const json = (v: unknown) => parsed(db, v)
  const out: Seen = doc
  let raw: Row[] = []
  if (readValues) {
    try {
      raw = await rowsOf(db, [...LINES.keys()].filter((k) => !k.startsWith('search.')))
    } catch (e) {
      // never the museum's harm: without them it is as it was built
      console.error('[museum] Sutradhar’s values could not be read:', e)
    }
  }
  if (token) {
    const exhibition = doc.exhibitionMeta?.id
    out.preview = 'ended'
    if (exhibition && tokenHolds(token, secret, { museum: siteId(), exhibition })) {
      try {
        const rows = await db.query<ChangeRow>("SELECT type, item, path, after, op FROM sd_changes WHERE museum = $1 AND state = 'draft' AND (exhibition = $2 OR exhibition IS NULL) ORDER BY id", [siteId(), exhibition])
        const drafts = rows.map((r) => ({ ...r, after: json(r.after) }))
        putIn(doc, drafts.filter((r) => r.type !== 'value'))
        raw = putValues(raw, drafts.filter((r) => r.type === 'value'))
        out.preview = 'drafts'
      } catch (e) {
        console.error('[museum] Sutradhar’s drafts could not be read:', e)
      }
    }
  }
  const values = cleanRows(raw)
  if (values) out.values = values
  return out
}

let words: { at: number; is: Promise<Row[]> } | null = null
/**
 * The curators' words for search engines and shared links, for the pages' `generateMetadata`. Asked for once a minute at most,
 * and never waited for longer than two seconds: without them the page has its own. Without an exhibition: this museum's own.
 * A title or a description set without a language is the English page's; the picture is everybody's.
 */
export async function searchWords(lang: string, exhibition: string = SITE.defaultExhibitionId, env: Record<string, string | undefined> = process.env): Promise<{ title?: string; description?: string; picture?: string }> {
  if (env.SUTRADHAR_VALUES !== '1') return {}
  if (!words || Date.now() - words.at > 60_000) {
    const ask = async (): Promise<Row[]> => cleanRows(await rowsOf((await (await import('./services')).services()).db, [...LINES.keys()].filter((k) => k.startsWith('search.')))) ?? []
    const late = new Promise<Row[]>((done) => setTimeout(done, 2000, []).unref?.())
    words = { at: Date.now(), is: Promise.race([ask().catch(() => []), late]) }
  }
  const rows = await words.is, said = lang === 'en' ? rows : rows.filter((r) => readScope(r.scope)?.lang)
  const of = (k: string) => nearest(k === 'picture' ? rows : said, `search.${k}`, { exhibition, lang })?.json as string | undefined
  return Object.fromEntries((['title', 'description', 'picture'] as const).flatMap((k) => (of(k) ? [[k, of(k)]] : [])))
}
