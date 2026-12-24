/**
 * The languages of the museum: English and the twenty-two of the Eighth Schedule, in the order of their English names. Everything that knows a language reads this list, the visitor's side and the studio alike; no other file names them one by one.
 *   shown   the visitor may choose it. True only when all its words are there; a half language is never shown.
 *   draft   no fluent reader has gone through it yet, and the museum says so.
 */
export const LANGUAGES = [
  { id: 'en', name: 'English', native: 'English', tag: 'en-IN', script: 'Latn', digits: 'latn', dir: 'ltr', draft: false, shown: true },
  { id: 'as', name: 'Assamese', native: 'অসমীয়া', tag: 'as-IN', script: 'Beng', digits: 'beng', dir: 'ltr', draft: true, shown: false },
  { id: 'bn', name: 'Bengali', native: 'বাংলা', tag: 'bn-IN', script: 'Beng', digits: 'beng', dir: 'ltr', draft: true, shown: true },
  { id: 'brx', name: 'Bodo', native: 'बर’', tag: 'brx-IN', script: 'Deva', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'doi', name: 'Dogri', native: 'डोगरी', tag: 'doi-IN', script: 'Deva', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'gu', name: 'Gujarati', native: 'ગુજરાતી', tag: 'gu-IN', script: 'Gujr', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'hi', name: 'Hindi', native: 'हिन्दी', tag: 'hi-IN', script: 'Deva', digits: 'latn', dir: 'ltr', draft: true, shown: true },
  { id: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', tag: 'kn-IN', script: 'Knda', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'ks', name: 'Kashmiri', native: 'کٲشُر', tag: 'ks-Arab-IN', script: 'Arab', digits: 'latn', dir: 'rtl', draft: true, shown: false },
  { id: 'kok', name: 'Konkani', native: 'कोंकणी', tag: 'kok-IN', script: 'Deva', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'mai', name: 'Maithili', native: 'मैथिली', tag: 'mai-IN', script: 'Deva', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'ml', name: 'Malayalam', native: 'മലയാളം', tag: 'ml-IN', script: 'Mlym', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'mni', name: 'Manipuri', native: 'ꯃꯤꯇꯩꯂꯣꯟ', tag: 'mni-Mtei-IN', script: 'Mtei', digits: 'mtei', dir: 'ltr', draft: true, shown: false },
  { id: 'mr', name: 'Marathi', native: 'मराठी', tag: 'mr-IN', script: 'Deva', digits: 'deva', dir: 'ltr', draft: true, shown: false },
  { id: 'ne', name: 'Nepali', native: 'नेपाली', tag: 'ne-IN', script: 'Deva', digits: 'deva', dir: 'ltr', draft: true, shown: false },
  { id: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', tag: 'or-IN', script: 'Orya', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', tag: 'pa-Guru-IN', script: 'Guru', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'sa', name: 'Sanskrit', native: 'संस्कृतम्', tag: 'sa-IN', script: 'Deva', digits: 'deva', dir: 'ltr', draft: true, shown: false },
  { id: 'sat', name: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', tag: 'sat-Olck-IN', script: 'Olck', digits: 'olck', dir: 'ltr', draft: true, shown: false },
  { id: 'sd', name: 'Sindhi', native: 'سنڌي', tag: 'sd-Arab-IN', script: 'Arab', digits: 'latn', dir: 'rtl', draft: true, shown: false },
  { id: 'ta', name: 'Tamil', native: 'தமிழ்', tag: 'ta-IN', script: 'Taml', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'te', name: 'Telugu', native: 'తెలుగు', tag: 'te-IN', script: 'Telu', digits: 'latn', dir: 'ltr', draft: true, shown: false },
  { id: 'ur', name: 'Urdu', native: 'اردو', tag: 'ur-IN', script: 'Arab', digits: 'latn', dir: 'rtl', draft: true, shown: false },
] as const satisfies readonly Language[]
export interface Language { id: string; /** in English */ name: string; /** in itself */ native: string; /** for lang attributes, dates and voices */ tag: string; script: string; digits: string; dir: 'ltr' | 'rtl'; draft: boolean; shown: boolean }
export type Lang = (typeof LANGUAGES)[number]['id']
/** Every language but English, in which everything is written first. */
export type AltLang = Exclude<Lang, 'en'>
export const isLanguage = (v: unknown): v is Lang => LANGUAGES.some((l) => l.id === v)
export const languageOf = (id: Lang): Language => LANGUAGES.find((l) => l.id === id)!
/** Every language but English: what the studio offers for a translation. */
export const OTHERS: readonly (Language & { id: AltLang })[] = LANGUAGES.filter((l): l is Extract<(typeof LANGUAGES)[number], { id: AltLang }> => l.id !== 'en')
