/** The sentences the server refuses with that a visitor reads. It sends the key beside the English (server/tell.ts); the page says it in the visitor's language. */
import { en, type DictKey } from '../i18n/en'

export type SaidKey = Extract<DictKey, `said.${string}`>
export const isSaid = (k: unknown): k is SaidKey => typeof k === 'string' && k.startsWith('said.') && Object.hasOwn(en, k)
