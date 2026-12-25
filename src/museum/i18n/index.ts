/**
 * I18N (client) — current language store + React hooks.
 *
 *   const t = useT();  t('hud.help')            // re-renders when the language changes
 *   t('map.goTo', { room })                      // interpolation
 *   tr('entry.enter')                            // non-React (current language)
 *   useLang() / setLang('hi')                    // persisted (localStorage) + `?lang=`
 *   await ready                                  // the words of the visitor's language are here (MuseumClient)
 *
 * The words of a language are fetched when it is chosen; until they are here the museum stays in the language it has.
 * `<html lang>` follows the language (fonts/screen readers/speech pick it up).
 */
import { useCallback } from 'react'
import { create } from 'zustand'
import { bcp47, isLang, langsOffered, languageOf, loadWords, loc as locFor, translate, type Lang, type Vars } from './core'
import type { DictKey } from './en'
import { held, setting, stand } from '../sutradhar/settings'

export * from './core'
export { rich } from './rich'

const KEY = 'museum.lang'

function wantedLang(): Lang {
  if (typeof window === 'undefined') return 'en'
  try {
    const q = new URLSearchParams(window.location.search).get('lang')
    if (isLang(q)) return q
    const s = localStorage.getItem(KEY)
    if (isLang(s)) return s
  } catch {
    /* storage unavailable */
  }
  return 'en'
}

interface LangState {
  lang: Lang
  /** The language last asked for: the menu shows it at once, the words follow. */
  asked: Lang
  setLang: (l: Lang) => Promise<boolean>
}

function applyDocumentLang(l: Lang) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = l === 'en' ? 'en' : bcp47(l)
  document.documentElement.dir = languageOf(l).dir
}

async function speak(lang: Lang): Promise<boolean> {
  const { setState: set, getState: get } = useLangStore
  set({ asked: lang })
  try {
    await loadWords(lang)
  } catch {
    if (get().asked === lang) set({ asked: get().lang })
    return false
  }
  if (get().asked !== lang) return true // another one was chosen meanwhile
  applyDocumentLang(lang)
  set({ lang })
  return true
}

export const useLangStore = create<LangState>(() => ({
  lang: 'en',
  asked: 'en',
  setLang: async (lang) => {
    const ok = await speak(lang)
    if (ok)
      try {
        localStorage.setItem(KEY, lang)
      } catch {
        /* ignore */
      }
    return ok
  },
}))
stand({ lang: useLangStore.getState().lang })
useLangStore.subscribe((s) => stand({ lang: s.lang }))

/** Resolves once the visitor's language is here (or could not be fetched: then the museum speaks English). */
export const ready: Promise<boolean> = typeof window === 'undefined' ? Promise.resolve(true) : speak(wantedLang())

export const getLang = () => useLangStore.getState().lang
export const setLang = (l: Lang) => useLangStore.getState().setLang(l)
export const useLang = () => useLangStore((s) => s.lang)

/** Translate in the current language (non-React callers; does not subscribe). */
export const tr = (key: DictKey, vars?: Vars) => translate(getLang(), key, vars)

export type T = (key: DictKey, vars?: Vars) => string

/** Translator bound to the current language; re-renders on change. */
export function useT(): T {
  const lang = useLang()
  return useCallback<T>((key, vars) => translate(lang, key, vars), [lang])
}

/** Localised content field in the current language (React). */
export function useLoc() {
  const lang = useLang()
  return useCallback(<O extends object, K extends keyof O & string>(item: O | null | undefined, field: K) => locFor(item, field, lang), [lang])
}

/** Once the curators' values are there: their language for a visitor who has not chosen one, and never one they do not offer. Resolves when its words are here. */
export function startLang(): Promise<boolean> {
  if (typeof window === 'undefined' || !held().some((r) => r.key.startsWith('languages.'))) return ready
  const ids = langsOffered().map((l) => l.id)
  const fits = (l: unknown): l is Lang => isLang(l) && ids.includes(l)
  let chosen: Lang | undefined
  try {
    chosen = [new URLSearchParams(window.location.search).get('lang'), localStorage.getItem(KEY)].find(fits)
  } catch {
    /* storage unavailable */
  }
  const wish = setting('languages', 'start')
  const device = wish === 'device' ? navigator.languages?.map((l) => l.split('-')[0]).find(fits) : wish
  const next = chosen ?? (fits(device) ? device : fits('en') ? 'en' : ids[0])
  return next === useLangStore.getState().asked ? ready : speak(next)
}
