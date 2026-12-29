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
import { CLOSABLE } from '../config/doors'
import { FEATURES, SECTIONS, SPACES } from '../config/home'
import { ZONES } from '../config/layout'
import { MUSEUM } from '../config/museum'
import { en } from '../i18n/en'
import { LANGUAGES } from '../i18n/languages'
import { home } from '../i18n/more/home'
import { pages } from '../i18n/more/pages'
import { nearest, readScope, type At, type Row } from './reach'

/** From the left and from the top, each 0 to 1. */
export type Spot = readonly [number, number]
interface Words { label: string; help?: string; says?: string }
export type Field<T> = Words & { built: T } & (
  | { kind: 'number'; min: number; max: number; step: number; unit?: string }
  | { kind: 'switch' }
  | { kind: 'choice'; options: readonly (readonly [string, string])[] }
  | { kind: 'text'; most: number; long?: boolean }
  | { kind: 'picture' }
  | { kind: 'sound' }
  | { kind: 'colour' }
  /** A day, like 2027-01-31. */
  | { kind: 'date' }
  /** An address on the web, or of a page of this museum. */
  | { kind: 'link' }
  /** [x, y, z] in metres. */
  | { kind: 'point' }
  /** A place in a picture: from the left and from the top, each 0 to 1, to three places. null: as made. */
  | { kind: 'spot' }
  /** Which of these, and in what order. */
  | { kind: 'list'; options: readonly (readonly [string, string])[]; least?: number }
  /** Short texts, one under the other. */
  | { kind: 'lines'; most: number; longest: number }
)
const num = (label: string, built: number, [min, max, step]: readonly [number, number, number], o: { unit?: string; help?: string } = {}): Field<number> => ({ kind: 'number', label, built, min, max, step, ...o })
const yes = (label: string, built: boolean, help?: string): Field<boolean> => ({ kind: 'switch', label, built, ...(help ? { help } : {}) })
const one = <T extends string>(label: string, built: NoInfer<T>, options: readonly (readonly [T, string])[], help?: string): Field<T> => ({ kind: 'choice', label, built, options, ...(help ? { help } : {}) })
const words = (label: string, most: number, says: string, long = false, help?: string): Field<string> => ({ kind: 'text', label, built: '', most, says, ...(long ? { long } : {}), ...(help ? { help } : {}) })
const picture = (label: string, says: string): Field<string> => ({ kind: 'picture', label, built: '', says })
const bare = (kind: 'date' | 'link' | 'sound' | 'colour', label: string, says: string, help?: string): Field<string> => ({ kind, label, built: '', says, ...(help ? { help } : {}) })
const list = (label: string, options: readonly (readonly [string, string])[], says: string, help?: string): Field<readonly string[]> => ({ kind: 'list', label, built: [], options, says, ...(help ? { help } : {}) })
const lines = (label: string, most: number, longest: number, says: string, help?: string): Field<readonly string[]> => ({ kind: 'lines', label, built: [], most, longest, says, ...(help ? { help } : {}) })
const point = (label: string, says: string, help?: string): Field<readonly number[]> => ({ kind: 'point', label, built: [], says, ...(help ? { help } : {}) })
const spot = (label: string, says: string, help?: string): Field<Spot | null> => ({ kind: 'spot', label, built: null, says, ...(help ? { help } : {}) })
/** Times what was made. */
const TIMES = 'Of what the museum was made with, which is 1.'

const V = MUSEUM.visitor
/** A text for each that a program made has; what it says now is its name. */
const said = (texts: readonly (readonly [string, string])[]): Record<string, Field<string>> =>
  Object.fromEntries(texts.map(([k, t]) => [k, words(t.length > 70 ? `${t.slice(0, 68)}…` : t, Math.max(60, Math.ceil(t.length * 2.6) + 14), t, t.length > 90)]))
const pictures = (of: readonly (readonly [string, string])[]): Record<string, Field<string>> => Object.fromEntries(of.map(([k, name]) => [k, picture(`Picture: ${name}`, 'its own')]))
const HOURS = [['morning', 'Morning'], ['midday', 'Midday'], ['golden', 'Golden hour'], ['dusk', 'Dusk'], ['night', 'Night']] as const
const ROOMS = ZONES.map((z) => [z.id, z.name] as const)
const TONGUES = LANGUAGES.filter((l) => l.shown).map((l) => [l.id, l.name] as const)
/** The home page's words, by their keys without `home.`; for search engines and shared links there is `search`. */
const FRONT = Object.entries(home).filter(([k]) => !/^home\.(title|about|share)$/.test(k)).map(([k, t]) => [k.slice(5), t] as const)
/** The words of the other pages that are read, but for those of a page that is missing: it is made before anybody asks. */
const PAGES = Object.entries(pages).filter(([k]) => !k.startsWith('missing.'))
/** Said of every text that can be set for each language. */
const EACH = 'Without a language it is the English one; every other language keeps its own until it is set for it.'
export const SETTINGS = {
  walking: { name: 'Walking', heading: 'Walking', fields: {
    speed: num('Walking', V.walkSpeed, [0.6, 2.5, 0.05], { unit: 'm/s' }),
    run: num('Running', V.briskSpeed, [1, 5, 0.1], { unit: 'm/s', help: 'With the shift key.' }),
    eyes: num('Height of the eyes', V.eyeHeight, [1.1, 1.9, 0.01], { unit: 'm', help: 'Lower: as a child, or from a wheelchair.' }),
    look: num('How fast one looks round', 1, [0.4, 2.5, 0.1], { help: `With the mouse, a finger and the arrow keys. ${TIMES}` }),
    wide: num('How much one sees at once', V.fov, [45, 75, 1], { unit: '°', help: 'From top to bottom. Above 65 things at the edge look stretched.' }),
    click: yes('A click on the floor walks there', true),
    ripple: yes('Ripples where one clicked', true),
    soft: num('Softness of starting and stopping', 1, [0.5, 3, 0.1], { help: `Higher: one glides. ${TIMES}` }),
    turnKeys: num('Speed of turning with the arrow keys', 1, [0.4, 2.5, 0.1], { help: TIMES }),
    filmLength: num('Length of the flight at the entrance', 11, [6, 40, 1], { unit: 's' }),
    touch: num('Dead middle of the stick on a telephone', 0.08, [0, 0.4, 0.02], { help: 'How far a finger moves before one walks, of the whole way.' }),
    buzz: yes('Trembling of the telephone', true, 'At a step chosen on the floor, a work opened, a block pressed on cloth.'),
    headsetTurn: num('One turn in a headset', 30, [15, 90, 15], { unit: '°' }),
    headsetReach: num('How far one can jump in a headset', 7.5, [4, 11, 0.5], { help: 'Speed of the thrown arc, m/s.' }),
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
  sky: { name: 'Sky', heading: 'Sky and weather', fields: {
    hourChoice: yes('A visitor can choose the hour', true),
    hours: list('Hours a visitor can choose', HOURS, 'all five'),
    dayLength: num('How long the light takes to change to another hour', 0.625, [0.125, 6, 0.125], { unit: 's' }),
    sunset: num('Glow of the evening sky', 1, [0, 2, 0.05], { help: TIMES }),
    clouds: num('Clouds', 1, [0, 2, 0.05], { help: `0: a clear sky. ${TIMES}` }),
    cloudSpeed: num('Speed of the clouds and the twinkling', 1, [0, 4, 0.1], { help: TIMES }),
    stars: num('Brightness of the stars', 1, [0, 3, 0.1], { help: `0: none. ${TIMES}` }),
    moon: num('Size of the moon', 1, [0.5, 8, 0.1], { help: TIMES }),
    moonPhase: one('Phase of the moon', 'full', [['full', 'Always full'], ['real', 'As it is tonight'], ['half', 'Half'], ['crescent', 'Crescent']]),
  } },
  quality: { name: 'Quality', heading: 'Quality', fields: {
    contrast: num('Contrast of the picture', 1, [0.7, 1.3, 0.05], { help: TIMES }),
    colours: num('Strength of its colours', 1, [0, 1.5, 0.05], { help: `0: black and white. ${TIMES}` }),
    start: one('Quality at the start', 'auto', [['auto', 'What the device can do'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], 'Never more than the device can do. A visitor’s own choice goes first.'),
    startPhone: one('Quality at the start on telephones', 'auto', [['auto', 'What the device can do'], ['low', 'Low'], ['medium', 'Medium']], 'Never more than the device can do.'),
    traced: yes('Pictures reckoned ray by ray', true, 'The button for them when one takes a photograph.'),
    shadows: yes('Shadows', true, 'Off: none on any device.'),
    mirrors: yes('Reflections in floors', true, 'Only on Ultra.'),
    glow: yes('Glow round lamps', true, 'Only from High up.'),
    finest: num('Finest picture', 2, [1, 2, 0.25], { help: 'Dots of the screen for each dot of the page, at most. Lower is faster on sharp screens.' }),
  } },
  sound: { name: 'Sound', heading: 'Sound', fields: {
    on: yes('Sound is on when one enters', false),
    all: num('Loudness of everything', 1, [0, 1, 0.05], { help: `Films and voices too, but not the device’s own voice. ${TIMES}` }),
    hush: num('How far other sounds fall while a film is heard', 0.72, [0, 1, 0.02], { help: '0: not at all, 1: to silence.' }),
    birds: num('Birds', 1, [0, 2, 0.05], { help: TIMES }),
    crickets: num('Crickets, frogs and owls', 1, [0, 2, 0.05], { help: TIMES }),
    wind: num('Wind and leaves', 1, [0, 2, 0.05], { help: TIMES }),
    water: num('Water', 1, [0, 2, 0.05], { help: TIMES }),
    rooms: num('Loudness of rooms and footsteps', 1, [0, 1.25, 0.05], { help: `Not of the films. ${TIMES}` }),
    steps: num('Loudness of the footsteps', 1, [0, 1.5, 0.05], { help: `0: none. ${TIMES}` }),
    echo: num('Echo of the footsteps', 1, [0, 2, 0.05], { help: TIMES }),
    guide: yes('The guided tour begins with its voice', false, 'Its recording in the visitor’s language, or the voice of the device.'),
    pace: num('Pace of the device’s voice', 0.95, [0.6, 1.4, 0.05]),
    voice: words('Voice of the device', 40, 'the first in the visitor’s language', false),
  } },
  works: { name: 'Works', heading: 'Works', fields: {
    approach: yes('A click on a work walks up to it', true),
    prompt: yes('Name of the work one stands at', true),
    closer: yes('Looking closely', true, 'The buttons that open a work to turn it or to come very near.'),
    listen: yes('“Listen” at every work', false, 'The device reads the text in the visitor’s language. A work with a recording always has the button.'),
    share: yes('Sharing a work', true),
    shown: yes('Shown', true, 'Off: visitors do not see it, in the rooms or on the page to read. Its record stays.'),
    from: bare('date', 'Shown from', 'always', 'The first day, in India.'),
    until: bare('date', 'Shown until', 'always', 'The last day, in India.'),
    order: num('Place in lists', 0, [-50, 50, 1], { help: 'On the page to read. Below 0 it comes earlier, above 0 later.' }),
    related: lines('Works that belong with it', 6, 120, 'none', 'Kind and id, like “artworks/shore-1”. Its panel leads to them.'),
    sale: bare('link', 'Where it can be bought', 'not for sale', 'Its panel gets a button that opens this address.'),
    spoken: bare('sound', 'Recording of its text', 'the recording in its record, if there is one', EACH),
    labelSide: one('Side of a picture’s label', 'right', [['left', 'Left'], ['right', 'Right'], ['none', 'No label']]),
    labelSize: num('Size of the labels', 1, [0.7, 1.6, 0.05], { help: `Beside pictures and on tables. ${TIMES}` }),
    frameWidth: num('Width of the frames', 1, [0.5, 2, 0.05], { help: `Of pictures that have one. ${TIMES}` }),
    matWidth: num('Width of the card inside the frames', 1, [0, 2, 0.05], { help: `Of pictures that have one. ${TIMES}` }),
    frameColour: bare('colour', 'Colour of the frames', 'as made', 'Painted in this colour; brass and wood go under the paint.'),
  } },
  pictures: { name: 'Pictures', heading: 'Pictures', fields: {
    focus: spot('What stays in sight', 'as made', 'Where a picture is cut to a shape, this place of it is kept. It holds for the file, wherever it is shown.'),
  } },
  rooms: { name: 'Rooms', heading: 'Rooms', fields: {
    name: words('Name of a room', 60, 'its own name', false, EACH),
    short: words('Short name of a room', 18, 'its own short name', false, EACH),
    closed: list('Rooms closed at present', ROOMS.filter(([id]) => CLOSABLE.includes(id)), 'none', 'A rope hangs across the door and says so; the map and the tour pass the room over. For one level of quality: closed on such devices only.'),
    arrive: point('Where one arrives', 'as built', 'When one chooses the room on the map. The height does not count.'),
    turn: num('Turned on arriving by', 0, [-180, 180, 5], { unit: '°', help: 'Above 0 to the right.' }),
    order: list('Order of the rooms on the page to read', ROOMS, 'as one walks', 'Rooms that are not named here follow in their own order.'),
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
  walks: { name: 'Walks', heading: 'Guided walks', fields: {
    children: lines('Walk for children', 30, 60, 'not offered', 'The ids of the stops of the guided walk, one under the other, in their order.'),
    short: lines('Short walk', 30, 60, 'not offered', 'The ids of the stops, in their order.'),
    scholars: lines('Walk for scholars', 60, 60, 'not offered', 'The ids of the stops, in their order.'),
  } },
  map: { name: 'Map', heading: 'Map', fields: {
    letters: num('Size of the names on the map', 1, [0.7, 1.6, 0.05], { help: TIMES }),
    size: num('Size of the map', 1, [0.7, 1.5, 0.05], { help: TIMES }),
    floor: bare('colour', 'Colour of the rooms on the map', 'as made'),
    here: bare('colour', 'Colour of the visitor on the map', 'as made'),
  } },
  home: { name: 'Home page', heading: 'Home page', fields: {
    news: words('Notice above everything', 300, 'none', true, 'Without a language it is shown to everybody, as English.'),
    newsFrom: bare('date', 'Notice from', 'at once', 'The first day, in India.'),
    newsUntil: bare('date', 'Notice until', 'it is taken away', 'The last day, in India.'),
    newsLink: bare('link', 'The notice leads to', 'nowhere'),
    picture: picture('Picture at the top', 'the museum’s own film or picture'),
    film: yes('Film at the top, where there is one', true),
    sections: list('Sections, and their order', SECTIONS, 'all, as made'),
    cards: list('Cards of rooms, and their order', SPACES.map((x) => [x.id, home[`home.space.${x.id}`]] as const), 'all, as made'),
    features: list('Cards of what one can do, and their order', FEATURES.map((x) => [x.id, home[`home.feature.${x.id}`]] as const), 'all, as made'),
    access: lines('List under “For everyone”', 10, 200, 'as made', EACH),
  } },
  front: { name: 'Words and pictures of the home page', heading: 'Words and pictures of the home page', fields: {
    ...said(FRONT),
    ...pictures([...SPACES.map((x) => [`space.${x.id}.picture`, home[`home.space.${x.id}`]] as const), ...FEATURES.map((x) => [`feature.${x.id}.picture`, home[`home.feature.${x.id}`]] as const)]),
  } },
  words: { name: 'Words of buttons, menus and hints', heading: 'Words of buttons, menus and hints', fields: said([...Object.entries(en), ...PAGES]) },
  look: { name: 'Look', heading: 'Look of the panels', fields: {
    accent: bare('colour', 'Colour of buttons and links', 'as made'),
    paper: bare('colour', 'Colour of the panels', 'as made', 'Light enough for dark letters.'),
    ink: bare('colour', 'Colour of the letters', 'as made', 'Strong contrast, when a visitor asks for it, goes before these.'),
    corners: num('Roundness of corners', 1, [0, 3, 0.25], { help: `0: sharp. ${TIMES}` }),
    headings: one('Letters of the headings', 'own', [['own', 'As made: Cormorant Garamond'], ['plain', 'Inter'], ['georgia', 'Georgia']]),
    letters: one('Letters of the text', 'own', [['own', 'As made: Inter'], ['serif', 'Cormorant Garamond'], ['georgia', 'Georgia']]),
    logo: picture('First logo', 'DC Handicrafts'),
    logoSecond: picture('Second logo', 'IIT Kharagpur'),
  } },
  visitors: { name: 'Visitors', heading: 'Visitors', fields: {
    comments: yes('Comments and guestbook', true, 'Off: nobody sees or writes any. They stay kept.'),
    commentsHeld: yes('Comments wait until somebody has read them', false, 'Those of accounts without a proved address always wait.'),
    commentsLongest: num('Longest comment', 1000, [100, 1000, 50], { unit: 'letters' }),
    badWords: lines('More words that are masked', 200, 40, 'none', 'Beside the museum’s own list, in the talk of visits together.'),
    prints: yes('Visitors can hand in what they made', true),
    printsShown: num('How many of them hang in the museum', 24, [1, 24, 1]),
    live: yes('Visits together', true, 'One sees other visitors and can talk.'),
    liveMost: num('How many visitors one sees', 40, [1, 40, 1]),
    school: yes('Visits led by a guide of the museum', true),
    counting: yes('Visits are counted', true, 'Off: nothing of a visit is sent or kept.'),
    countingDays: num('Days for which counts are kept', 0, [0, 730, 1], { help: '0: as set in the museum’s own office, 180 to begin with.' }),
  } },
  languages: { name: 'Languages', heading: 'Languages', fields: {
    list: list('Languages in the menu, and their order', TONGUES, 'all'),
    start: one<string>('Language at the start', 'en', [...TONGUES, ['device', 'That of the device']], 'In the rooms. A visitor’s own choice goes first. Pages that are read begin in English.'),
  } },
  search: { name: 'Search engines', heading: 'Search engines and links', fields: {
    title: words('Title', 70, 'the museum’s own title', false, EACH),
    description: words('Description', 200, 'the museum’s own description', true, EACH),
    picture: picture('Picture of a shared link', 'the museum’s own picture'),
    found: yes('Search engines may list the museum', true),
    forward: lines('Old addresses that lead to new ones', 100, 300, 'none', 'One in each line: /old-page /new-page.'),
  } },
}

type All = typeof SETTINGS
export type Group = keyof All
type Fields<G extends Group> = All[G]['fields']
type Of<X> = X extends { built: infer T } ? T : never
type Any = Field<number> | Field<boolean> | Field<string> | Field<readonly string[]> | Field<readonly number[]> | Field<Spot | null>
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
  'sound.voice': ['lang'],
  'sound.birds': ['hour'],
  'sound.crickets': ['hour'],
  'sound.wind': ['room', 'hour'],
  'sound.water': ['hour'],
  'sky.sunset': ['hour'],
  'sky.clouds': ['hour'],
  'works.shown': ['work'],
  'works.from': ['work'],
  'works.until': ['work'],
  'works.order': ['work'],
  'works.related': ['work'],
  'works.sale': ['work'],
  'works.spoken': ['work', 'lang'],
  'works.labelSide': ['room', 'work'],
  'works.labelSize': ['room', 'work'],
  'works.frameWidth': ['room', 'work'],
  'works.matWidth': ['room', 'work'],
  'works.frameColour': ['room', 'work'],
  // the "work" is a file of the museum: work:files/<the name it is stored under>
  'pictures.focus': ['work'],
  'rooms.name': ['room', 'lang'],
  'rooms.short': ['room', 'lang'],
  'rooms.closed': ['hour', 'quality'],
  'rooms.arrive': ['room'],
  'rooms.turn': ['room'],
  'home.news': ['lang'],
  // without a language: for every language
  'home.picture': ['lang'],
  'home.film': ['lang'],
  'home.access': ['lang'],
  ...Object.fromEntries([...Object.keys(en), ...PAGES.map(([k]) => k)].map((k) => [`words.${k}`, ['lang']])),
  ...Object.fromEntries(FRONT.map(([k]) => [`front.${k}`, ['lang']])),
}
/** Said of one work, one file or one room, never of the whole museum. */
export const ONLY: ReadonlySet<string> = new Set<Name>(['works.shown', 'works.from', 'works.until', 'works.order', 'works.related', 'works.sale', 'works.spoken', 'pictures.focus', 'rooms.name', 'rooms.short', 'rooms.arrive', 'rooms.turn'])

/** Every line by its key. */
export const LINES: ReadonlyMap<string, Any> = new Map(Object.entries(SETTINGS).flatMap(([g, { fields }]) => Object.entries(fields as unknown as Record<string, Any>).map(([f, x]) => [`${g}.${f}`, x] as const)))

/** What is wrong with a value, in a sentence for the curator; null: nothing. */
export function wrong(f: Any, v: unknown): string | null {
  switch (f.kind) {
    case 'number': return typeof v === 'number' && v >= f.min && v <= f.max ? null : `“${f.label}” is a number from ${f.min} to ${f.max}.`
    case 'switch': return typeof v === 'boolean' ? null : `“${f.label}” is on or off.`
    case 'choice': return f.options.some(([o]) => o === v) ? null : `“${f.label}” is one of: ${f.options.map(([, l]) => l).join(', ')}.`
    case 'text': return typeof v === 'string' && v.length <= f.most ? null : `“${f.label}” has at most ${f.most} letters.`
    // of this website, or by https: search engines and messengers fetch it
    case 'picture': case 'sound': return typeof v === 'string' && v.length <= 500 && (v === '' || /^(\/(?!\/)|https:\/\/)[^\s"'<>\\]+$/.test(v)) ? null : `“${f.label}” is a ${f.kind === 'sound' ? 'recording' : 'picture'} of the museum’s files.`
    case 'colour': return typeof v === 'string' && /^(#[0-9a-f]{6})?$/i.test(v) ? null : `“${f.label}” is a colour, like #c08040.`
    case 'date': return typeof v === 'string' && (v === '' || (/^\d{4}-\d\d-\d\d$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.startsWith(v))) ? null : `“${f.label}” is a day, like 2027-01-31.`
    case 'link': return typeof v === 'string' && v.length <= 500 && (v === '' || /^(\/(?!\/)|https:\/\/)[^\s"'<>\\]+$/.test(v)) ? null : `“${f.label}” is an address that begins with https://.`
    case 'point': return Array.isArray(v) && (v.length === 0 || v.length === 3) && v.every((x) => typeof x === 'number' && Math.abs(x) < 1000) ? null : `“${f.label}” is three numbers, in metres.`
    case 'spot': return v === null || (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && x >= 0 && x <= 1 && Math.round(x * 1000) / 1000 === x)) ? null : `“${f.label}” is two numbers from 0 to 1, from the left and from the top, to three places.`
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
    if (!f || !at || wrong(f, r.json) || Object.keys(at).some((k) => k !== 'exhibition' && !REACH[r.key as Name]?.includes(k as Reach)) || (ONLY.has(r.key) && !at.room && !at.work)) return []
    return [{ scope: r.scope, key: r.key, json: r.json }]
  })
  return out.length ? out : undefined
}

/** Texts and recordings are in a language: one that was set without saying which is the English one, and stands in no other. */
const IN_ENGLISH = (key: string) => /^(words|front)\.|^(search\.(title|description)|home\.access|rooms\.(name|short)|works\.spoken)$/.test(key)
const near = (from: readonly Row[], key: string, at: At) => nearest(at.lang && at.lang !== 'en' && IN_ENGLISH(key) ? from.filter((r) => r.key === key && readScope(r.scope)?.lang) : from, key, at)?.json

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
export const held = (): readonly Row[] => rows
/** Another number each time a setting without a place of its own may have become another. */
export const settingsTurn = () => turn
/** The same from rows of one's own, for the server: everything about the place is said. */
export function settingIn<G extends Group, F extends keyof Fields<G> & string>(from: readonly Row[], group: G, field: F, at: At): Of<Fields<G>[F]> {
  return (near(from, `${group}.${field}`, at) ?? (SETTINGS[group].fields as unknown as Record<string, Any>)[field].built) as Of<Fields<G>[F]>
}
export function setting<G extends Group, F extends keyof Fields<G> & string>(group: G, field: F, at?: At): Of<Fields<G>[F]> {
  const built = (SETTINGS[group].fields as unknown as Record<string, Any>)[field].built
  if (!rows.length) return built as Of<Fields<G>[F]>
  const key = `${group}.${field}`
  if (at) return (near(rows, key, { ...here, ...at }) ?? built) as Of<Fields<G>[F]>
  if (!found.has(key)) found.set(key, near(rows, key, here) ?? built)
  return found.get(key) as Of<Fields<G>[F]>
}
