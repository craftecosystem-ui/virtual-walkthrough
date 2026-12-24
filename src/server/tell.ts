import type { SaidKey } from '../museum/api/said'
import { en } from '../museum/i18n/en'
import { HttpError } from './util'

/** Refuses with a sentence a visitor reads: in English in `error`, and by its key, so that the page can say it in the visitor's language. */
export const tell = (status: number, key: SaidKey): never => {
  throw new HttpError(status, en[key], { key })
}
