/** The device's own voice, in the visitor's language. */
import { bcp47, languageOf, type Lang } from '../i18n/core'
import { setting } from '../sutradhar/settings'

const synth = () => (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined' ? null : speechSynthesis)
/** Whether a voice speaks this language and reads its script: `sat` is not `sa`, and a voice from Lahore cannot read Gurmukhi. */
export function speaks(voice: string, l: Lang): boolean {
  const [own, ...more] = voice.toLowerCase().replaceAll('_', '-').split('-')
  if (own !== l) return false
  const script = more.find((k) => k.length === 4) ?? (l === 'pa' && more.includes('pk') ? 'arab' : null)
  return !script || script === languageOf(l).script.toLowerCase()
}
/** The best one there is: as it is spoken in India, and on the device rather than from the network. */
function pick(l: Lang): SpeechSynthesisVoice | null {
  const all = synth()?.getVoices().filter((v) => speaks(v.lang, l)) ?? []
  const wish = setting('sound', 'voice', { lang: l }).toLowerCase(), named = wish && all.find((v) => v.name.toLowerCase().includes(wish))
  if (named) return named
  const india = all.filter((v) => /[-_]in$/i.test(v.lang))
  const pool = india.length ? india : all
  return pool.find((v) => v.localService) ?? pool[0] ?? null
}
/** Devices load their voices late, and many have none for most languages of India: then the captions stay silent, and no other language's voice reads them. */
export function onVoices(f: () => void) {
  const s = synth()
  s?.addEventListener?.('voiceschanged', f)
  return () => s?.removeEventListener?.('voiceschanged', f)
}
/** English is always tried: some browsers list no voices and speak all the same. */
export const hasVoice = (l: Lang) => !!synth() && (l === 'en' || !!pick(l))

/** Reads something aloud, a sentence at a time (some browsers fall silent in the middle of a long text). `done` says whether all of it was heard. Gives back how to stop it, or null where there is no voice for the language. */
export function talk(text: string, l: Lang, rate: number, done: (whole: boolean) => void): (() => void) | null {
  const s = synth()
  if (!s || !hasVoice(l)) return null
  const v = pick(l)
  const parts = text.match(/[^.!?।؟۔᱾꯫]+[.!?।؟۔᱾꯫]*\s*/g) ?? [text]
  let on = true
  let i = 0
  const end = (whole: boolean) => {
    if (!on) return
    on = false
    done(whole)
  }
  const say = () => {
    if (!on) return
    if (i >= parts.length) return end(true)
    const u = new SpeechSynthesisUtterance(parts[i++].trim())
    if (v) u.voice = v
    u.lang = bcp47(l)
    u.rate = rate
    u.onend = say
    u.onerror = () => end(false)
    s.speak(u)
  }
  s.cancel()
  say()
  return () => {
    on = false
    s.cancel()
  }
}
