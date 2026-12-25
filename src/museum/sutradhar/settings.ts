/**
 * What this museum lets its curators set in Sutradhar beyond its records (docs/MUSEUM-SIDE.md there): one record for each
 * group, kept in `sd_values`. This list is the only one: the server sends what is in it, the page takes what is in it, and
 * Sutradhar's screens are made from it (scripts/museums/make.mjs there), each field with the line that reads it.
 *
 *   setting('walking', 'eyes')      the curator's value, or `built`, which is the museum as it was made
 *
 * `built` is always what the museum does without Sutradhar, so with nothing set nothing is different. What a visitor has
 * chosen on this device goes before all of it. Values arrive before the scene is imported (content/content.ts), so a module
 * of the scene may read one while it loads; the modules content.ts itself imports must read them later, when used
 * (tests/unit/sutradhar-settings.test.ts holds both).
 */
import { MUSEUM } from '../config/museum'

interface Words { label: string; help?: string; says?: string }
export type Field<T> = Words & { built: T } & (
  | { kind: 'number'; min: number; max: number; step: number; unit?: string }
  | { kind: 'switch' }
  | { kind: 'choice'; options: readonly (readonly [string, string])[] }
  | { kind: 'text'; most: number; long?: boolean }
  | { kind: 'picture' }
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
    lamps: num('Strength of the spotlights', 1, [0.4, 1.6, 0.05], { help: TIMES }),
    warmth: num('Warmth of the spotlights', 0, [-1, 1, 0.1], { help: 'Below 0 whiter, above 0 more golden.' }),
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
export type Values = Partial<Record<string, Record<string, number | boolean | string>>>
type Any = Field<number> | Field<boolean> | Field<string>

const table = SETTINGS as unknown as Record<string, { name: string; heading: string; fields: Record<string, Any> }>
/** What is wrong with a value, in a sentence for the curator; null: nothing. */
export function wrong(f: Any, v: unknown): string | null {
  switch (f.kind) {
    case 'number': return typeof v === 'number' && v >= f.min && v <= f.max ? null : `“${f.label}” is a number from ${f.min} to ${f.max}.`
    case 'switch': return typeof v === 'boolean' ? null : `“${f.label}” is on or off.`
    case 'choice': return f.options.some(([o]) => o === v) ? null : `“${f.label}” is one of: ${f.options.map(([, l]) => l).join(', ')}.`
    case 'text': return typeof v === 'string' && v.length <= f.most ? null : `“${f.label}” has at most ${f.most} letters.`
    // of this website, or by https: search engines and messengers fetch it
    case 'picture': return typeof v === 'string' && v.length <= 500 && (v === '' || /^(\/(?!\/)|https:\/\/)[^\s"'<>\\]+$/.test(v)) ? null : `“${f.label}” is a picture of the museum’s files.`
  }
}
/** The first thing wrong with a whole record: Sutradhar asks before it keeps a draft and before it publishes. */
export function refusal(group: string, item: Record<string, unknown>): { field: string; message: string } | null {
  if (!Object.hasOwn(table, group)) return { field: '', message: 'This museum has no such settings.' }
  const { fields } = table[group]
  for (const [k, v] of Object.entries(item)) {
    if (k === 'id' || v === undefined || v === null) continue
    if (!Object.hasOwn(fields, k)) return { field: k, message: 'This museum does not read that.' }
    const message = wrong(fields[k], v)
    if (message) return { field: k, message }
  }
  if (group === 'walking') {
    const at = (k: 'speed' | 'run') => (typeof item[k] === 'number' ? item[k] : SETTINGS.walking.fields[k].built)
    if (at('run') < at('speed')) return { field: typeof item.run === 'number' ? 'run' : 'speed', message: 'Running cannot be slower than walking.' }
  }
  return null
}
/** Only what this museum reads and can use. A value that is wrong counts as not set. */
export function cleanValues(raw: Record<string, unknown>): Values | undefined {
  const out: Values = {}
  for (const [g, { fields }] of Object.entries(table)) {
    const r = Object.hasOwn(raw, g) ? raw[g] : null
    if (!r || typeof r !== 'object') continue
    for (const [k, f] of Object.entries(fields)) {
      const v = (r as Record<string, unknown>)[k]
      if (v !== undefined && !wrong(f, v)) (out[g] ??= {})[k] = v as number | boolean | string
    }
  }
  return Object.keys(out).length ? out : undefined
}

let now: Values = {}
/** Before the scene is imported (sutradhar/values.ts). */
export function hold(v: Values | undefined) {
  now = v ?? {}
}
export function setting<G extends Group, F extends keyof Fields<G> & string>(group: G, field: F): Of<Fields<G>[F]> {
  return (now[group]?.[field] ?? table[group].fields[field].built) as Of<Fields<G>[F]>
}
