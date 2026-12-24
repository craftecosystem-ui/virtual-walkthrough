/** What a museum's record says of a work (config/sourcedTextiles.ts, `metadata`), beside it in the info panel. */
import { figuresIn, inWords, translate, type Lang } from './core'

/** Kept as the record has them, in every language: numbers, addresses, and the credit line the museum asks for. */
export const AS_RECORDED = ['Object number', 'Credit', 'Record']

const SIZE = /^([\d.]+(?: × [\d.]+)*) cm$/
/** `267.3 × 188 cm`, in the figures and with the unit of the language. */
const sizeIn = (lang: Lang, s: string) => {
  const m = SIZE.exec(s)
  return m ? translate(lang, 'unit.cm', { n: figuresIn(lang, m[1]) }) : inWords(lang, s)
}

export const recordIn = (lang: Lang, record: Record<string, string>): [string, string][] =>
  Object.entries(record).map(([k, v]) => [inWords(lang, k), AS_RECORDED.includes(k) ? v : k === 'Size' ? sizeIn(lang, v) : inWords(lang, v)])
