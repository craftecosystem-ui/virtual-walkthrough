import { OLD_TEXTS } from './oldTexts'

type Item = Record<string, unknown>
const isItem = (v: unknown): v is Item => !!v && typeof v === 'object' && !Array.isArray(v)
const isOld = (v: unknown) => typeof v === 'string' && OLD_TEXTS.has(v)
/** Without these an item cannot be shown or opened. */
const NAMES = ['title', 'name', 'label']

/** The part of the code's list that stands where `x` stands: the same label, or the same place if the label is an old one. */
const partFor = (x: Item, i: number, own: unknown): Item | undefined => {
  const list = Array.isArray(own) ? own.filter(isItem) : []
  return isOld(x.label) ? list[i] : list.find((y) => y.label === x.label)
}

function itemGivesWay(saved: Item, own: Item | undefined): Item {
  const out: Item = { ...saved }
  for (const [k, v] of Object.entries(saved)) {
    if (Array.isArray(v)) out[k] = v.map((x, i) => (isItem(x) ? itemGivesWay(x, partFor(x, i, own?.[k])) : x))
    if (!isOld(v) || (!own && NAMES.includes(k))) continue
    if (own?.[k] !== undefined) out[k] = own[k]
    else if (own) delete out[k]
    else out[k] = ''
    // What was saved in other languages for this field translates the old sentence: it goes with it.
    const said = { ...(isItem(saved.i18n) ? saved.i18n : {}), ...(isItem(out.i18n) ? out.i18n : {}) }
    const ours = isItem(own?.i18n) ? own.i18n : {}
    for (const lang of new Set([...Object.keys(said), ...Object.keys(ours)])) {
      const words = { ...(isItem(said[lang]) ? said[lang] : {}) }
      delete words[k]
      const word = isItem(ours[lang]) ? ours[lang][k] : undefined
      if (word !== undefined) words[k] = word
      said[lang] = words
    }
    if (Object.keys(said).length) out.i18n = said
  }
  return out
}

/**
 * Saved content as visitors read it: a text that is, word for word, one of the old ones gives way to the code's own
 * text for that very field of that very item, or to nothing if the code has none. Everything else stays as it was saved.
 */
export function giveWay<T extends object>(saved: T, own: object): T {
  const out = { ...saved } as Item
  for (const [k, list] of Object.entries(saved)) {
    if (!Array.isArray(list)) continue
    const ours = (own as Item)[k]
    const byId = new Map(Array.isArray(ours) ? ours.filter(isItem).map((x) => [x.id, x]) : [])
    out[k] = list.map((x: unknown) => (isItem(x) && typeof x.id === 'string' ? itemGivesWay(x, byId.get(x.id)) : x))
  }
  return out as T
}
