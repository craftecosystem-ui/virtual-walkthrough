/**
 * What this museum lets its curators set in Sutradhar beyond its records (docs/MUSEUM-SIDE.md there): each line is a value
 * of its own in `sd_values`, with the key `<group>.<field>`. This list is the only one: the server sends what is in it, the
 * page takes what is in it, and Sutradhar's screens are made from it (scripts/museums/ledger.mjs there).
 *
 *   setting('walking', 'eyes')                       the curators' value where the visitor is now, or `built`
 *   setting('light', 'lamps', { room: 'ring-a' })    the same for another place
 *
 * `built` is always what the museum does without Sutradhar, so with nothing set nothing is different. What a visitor has
 * chosen on this device goes before all of it. Every line can be set for the museum and for one exhibition; what else it
 * can be set for is in REACH, and only what the code that reads it really asks for may stand there. Values arrive before
 * the scene is imported (content/content.ts), so a module of the scene may read one while it loads; the modules content.ts
 * itself imports must read them later, when used (tests/unit/sutradhar-settings.test.ts holds both).
 */
import { MUSEUM } from '../config/museum'
import { nearest, readScope, type At, type Row } from './reach'

interface Words { label: string; help?: string; says?: string }
export type Field<T> = Words & { built: T } & (
  | { kind: 'number'; min: number; max: number; step: number; unit?: string }
  | { kind: 'switch' }
  | { kind: 'choice'; options: readonly (readonly [string, string])[] }
  | { kind: 'text'; most: number; long?: boolean }
  | { kind: 'picture' }
  | { kind: 'sound' }
  | { kind: 'colour' }
  /** Which of these, and in what order. */
  | { kind: 'list'; options: readonly (readonly [string, string])[]; least?: number }
  /** Short texts, one under the other. */
  | { kind: 'lines'; most: number; longest: number }
)
const num = (label: string, built: number, [min, max, step]: readonly [number, number, number], o: { unit?: string; help?: string } = {}): Field<number> => ({ kind: 'number', label, built, min, max, step, ...o })
const yes = (label: string, built: boolean, help?: string): Field<boolean> => ({ kind: 'switch', label, built, ...(help ? { help } : {}) })
const one = <T extends string>(label: string, built: NoInfer<T>, options: readonly (readonly [T, string])[], help?: string): Field<T> => ({ kind: 'choice', label, built, options, ...(help ? { help } : {}) })
const words = (label: string, most: number, says: string, long = false): Field<string> => ({ kind: 'text', label, built: '', most, says, ...(long ? { long } : {}) })
const picture = (label: string, says: string): Field<string> => ({ kind: 'picture', label, built: '', says })
/** Times what was made. */
const TIMES = 'Of what the museum was made with, which is 1.'

const V = MUSEUM.visitor
export const SETTINGS = {
  walking: { name: 'Walking', heading: 'Walking', fields: {
    speed: num('Walking', V.walkSpeed, [0.6, 2.5, 0.05], { unit: 'm/s' }),
    run: num('Running', V.briskSpeed, [1, 5, 0.1], { unit: 'm/s', help: 'With the shift key.' }),
    eyes: num('Height of the eyes', V.eyeHeight, [1.1, 1.9, 0.01], { unit: 'm', help: 'Lower: as a child, or from a wheelchair.' }),
    look: num('How fast one looks round', 1, [0.4, 2.5, 0.1], { help: `With the mouse, a finger and the arrow keys. ${TIMES}` }),
    wide: num('How much one sees at once', V.fov, [45, 75, 1], { unit: '°', help: 'From top to bottom. Above 65 things at the edge look stretched.' }),
    click: yes('A click on the floor walks there', true),
    ripple: yes('Ripples where one clicked', true),
  } },
  light: { name: 'Light', heading: 'Light and air', fields: {
    brightness: num('Brightness of the picture', 1, [0.7, 1.4, 0.05], { help: TIMES }),
    night: num('How well one sees in the dark', 1, [0.7, 1.8, 0.05], { help: `Eyes get used to the dark. ${TIMES}` }),
    sun: num('Strength of the direct sun and moon', 1, [0.4, 1.6, 0.05], { help: TIMES }),
    lamps: num('Strength of the lamps', 1, [0, 2, 0.05], { help: `Of the lamps on the works. 0: off. ${TIMES}` }),
    warmth: num('Warmth of the lamps', 0, [-1, 1, 0.1], { help: 'Below 0 whiter, above 0 more golden.' }),
    width: num('Width of the lamps’ light', 1, [0.5, 1.5, 0.05], { help: `Narrow picks a work out, wide lights the wall round it. ${TIMES}` }),
    fill: num('Soft light in the rooms', 1, [0.3, 2, 0.05], { help: `The light that comes from everywhere. Less of it makes the lamps stand out. ${TIMES}` }),
    hour: one('Hour at the start', 'midday', [['morning', 'Morning'], ['midday', 'Midday'], ['golden', 'Golden hour'], ['dusk', 'Dusk'], ['night', 'Night']], 'A visitor who has chosen another finds that one again.'),
    turned: num('The sun and the moon turned by', 0, [-60, 60, 5], { unit: '°', help: 'Above 0 clockwise, seen from above.' }),
  } },
  quality: { name: 'Quality', heading: 'Quality', fields: {
    start: one('Quality at the start', 'auto', [['auto', 'What the device can do'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], 'Never more than the device can do. A visitor’s own choice goes first.'),
    shadows: yes('Shadows', true, 'Off: none on any device.'),
    mirrors: yes('Reflections in floors', true, 'Only on Ultra.'),
    glow: yes('Glow round lamps', true, 'Only from High up.'),
    finest: num('Finest picture', 2, [1, 2, 0.25], { help: 'Dots of the screen for each dot of the page, at most. Lower is faster on sharp screens.' }),
  } },
  sound: { name: 'Sound', heading: 'Sound', fields: {
    on: yes('Sound is on when one enters', false),
    rooms: num('Loudness of rooms and footsteps', 1, [0, 1.25, 0.05], { help: `Not of the films. ${TIMES}` }),
    steps: num('Loudness of the footsteps', 1, [0, 1.5, 0.05], { help: `0: none. ${TIMES}` }),
    echo: num('Echo of the footsteps', 1, [0, 2, 0.05], { help: TIMES }),
    guide: yes('The guided tour begins with its voice', false, 'Its recording in the visitor’s language, or the voice of the device.'),
    pace: num('Pace of the device’s voice', 0.95, [0.6, 1.4, 0.05]),
  } },
  works: { name: 'At a work', heading: 'At a work', fields: {
    approach: yes('A click on a work walks up to it', true),
    prompt: yes('Name of the work one stands at', true),
    closer: yes('Looking closely', true, 'The buttons that open a work to turn it or to come very near.'),
    listen: yes('“Listen” at every work', false, 'The device reads the text in the visitor’s language. A work with a recording always has the button.'),
    share: yes('Sharing a work', true),
  } },
  visit: { name: 'The visit', heading: 'The visit', fields: {
    film: yes('Flight on arrival', true),
    map: one('Map at the start', 'wide', [['wide', 'Open on wide screens'], ['open', 'Open'], ['closed', 'Closed']]),
    tour: yes('Buttons of the guided tour', true),
    trail: yes('Trail for families and schools', true),
    photo: yes('Taking photographs', true),
    headset: yes('Headset', true, 'Shown only where one is connected.'),
    whole: yes('Button for the whole screen', true),
    hints: yes('Hints after entering', true),
  } },
  ease: { name: 'Ease of use', heading: 'Ease of use', fields: {
    calm: yes('Calm motion from the start', false, 'Each visitor can change these in Help. A device that asks for it always gets it.'),
    contrast: yes('Strong contrast from the start', false),
    large: yes('Larger letters from the start', false),
  } },
  search: { name: 'Search engines', heading: 'Search engines and links', fields: {
    title: words('Title', 70, 'the museum’s own title'),
    description: words('Description', 200, 'the museum’s own description', true),
    picture: picture('Picture of a shared link', 'the museum’s own picture'),
  } },
}

type All = typeof SETTINGS
export type Group = keyof All
type Fields<G extends Group> = All[G]['fields']
type Of<X> = X extends { built: infer T } ? T : never
type Any = Field<number> | Field<boolean> | Field<string> | Field<readonly string[]>
type Name = { [G in Group]: `${G}.${keyof Fields<G> & string}` }[Group]
export type Reach = 'room' | 'work' | 'lang' | 'hour' | 'quality'

/** What else than the museum and an exhibition a line can be set for. */
export const REACH: Partial<Record<Name, readonly Reach[]>> = {
  'light.brightness': ['room', 'hour', 'quality'],
  'light.night': ['room', 'quality'],
  'light.sun': ['hour'],
  'light.lamps': ['room', 'work', 'hour'],
  'light.warmth': ['room', 'work', 'hour'],
  'light.width': ['room', 'work'],
  'light.fill': ['room', 'hour'],
  'light.turned': ['hour'],
  // each level of quality has its own make-up, so these are read for each
  'quality.shadows': ['quality'],
  'quality.mirrors': ['quality'],
  'quality.glow': ['quality'],
  'quality.finest': ['quality'],
  'sound.rooms': ['room', 'hour'],
  'sound.steps': ['room'],
  'sound.echo': ['room'],
  'sound.pace': ['lang'],
  'search.title': ['lang'],
  'search.description': ['lang'],
}

/** Every line by its key. */
export const LINES: ReadonlyMap<string, Any> = new Map(Object.entries(SETTINGS).flatMap(([g, { fields }]) => Object.entries(fields as Record<string, Any>).map(([f, x]) => [`${g}.${f}`, x] as const)))

/** What is wrong with a value, in a sentence for the curator; null: nothing. */
export function wrong(f: Any, v: unknown): string | null {
  switch (f.kind) {
    case 'number': return typeof v === 'number' && v >= f.min && v <= f.max ? null : `“${f.label}” is a number from ${f.min} to ${f.max}.`
    case 'switch': return typeof v === 'boolean' ? null : `“${f.label}” is on or off.`
    case 'choice': return f.options.some(([o]) => o === v) ? null : `“${f.label}” is one of: ${f.options.map(([, l]) => l).join(', ')}.`
    case 'text': return typeof v === 'string' && v.length <= f.most ? null : `“${f.label}” has at most ${f.most} letters.`
    // of this website, or by https: search engines and messengers fetch it
    case 'picture': case 'sound': return typeof v === 'string' && v.length <= 500 && (v === '' || /^(\/(?!\/)|https:\/\/)[^\s"'<>\\]+$/.test(v)) ? null : `“${f.label}” is a ${f.kind === 'sound' ? 'recording' : 'picture'} of the museum’s files.`
    case 'colour': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? null : `“${f.label}” is a colour, like #c08040.`
    case 'list': return Array.isArray(v) && v.length >= (f.least ?? 0) && new Set(v).size === v.length && v.every((x) => f.options.some(([o]) => o === x)) ? null : `“${f.label}” is ${f.least ? `at least ${f.least}` : 'any'} of: ${f.options.map(([, l]) => l).join(', ')}.`
    case 'lines': return Array.isArray(v) && v.length <= f.most && v.every((x) => typeof x === 'string' && x.length <= f.longest) ? null : `“${f.label}” is at most ${f.most} lines of ${f.longest} letters.`
  }
}
/** Only what this museum reads and can use; what is wrong counts as not set, and the next nearest holds. undefined: nothing. */
export function cleanRows(raw: unknown): Row[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = (raw as Partial<Row>[]).flatMap((r) => {
    if (!r || typeof r !== 'object' || typeof r.scope !== 'string' || typeof r.key !== 'string' || r.json === undefined || r.json === null) return []
    const f = LINES.get(r.key), at = readScope(r.scope)
    if (!f || !at || wrong(f, r.json) || Object.keys(at).some((k) => k !== 'exhibition' && !REACH[r.key as Name]?.includes(k as Reach))) return []
    return [{ scope: r.scope, key: r.key, json: r.json }]
  })
  return out.length ? out : undefined
}

let rows: readonly Row[] = []
let here: At = {}
let turn = 0
const found = new Map<string, unknown>()
/** Before the scene is imported (sutradhar/values.ts). */
export function hold(v: readonly Row[] | undefined) {
  rows = v ?? []
  found.clear()
  turn++
}
/** Where the visitor is now: the scene says so whenever it changes. */
export function stand(at: At) {
  if (!Object.entries(at).some(([k, v]) => here[k as keyof At] !== v)) return
  here = { ...here, ...at }
  if (!rows.length) return
  found.clear()
  turn++
}
/** Another number each time a setting without a place of its own may have become another. */
export const settingsTurn = () => turn
export function setting<G extends Group, F extends keyof Fields<G> & string>(group: G, field: F, at?: At): Of<Fields<G>[F]> {
  const built = (SETTINGS[group].fields as unknown as Record<string, Any>)[field].built
  if (!rows.length) return built as Of<Fields<G>[F]>
  const key = `${group}.${field}`
  if (at) return (nearest(rows, key, { ...here, ...at })?.json ?? built) as Of<Fields<G>[F]>
  if (!found.has(key)) found.set(key, nearest(rows, key, here)?.json ?? built)
  return found.get(key) as Of<Fields<G>[F]>
}
