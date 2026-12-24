/** Where Sutradhar, the museums' common office, is on this site; null when the site was built without it (next.config.ts). Offered to staff only. */
export const OFFICE = process.env.NEXT_PUBLIC_SUTRADHAR_HERE === '1' ? '/sutradhar' : null

/** Words only staff see, so they are no gap in a visitor's dictionary: a language without them shows English, and says so. */
const OPEN: Record<string, string> = { en: 'Open in Sutradhar', hi: 'सूत्रधार में खोलें', bn: 'সূত্রধারে খুলুন' }
export const openInSutradhar = (lang: string): { words: string; lang: string } => (OPEN[lang] ? { words: OPEN[lang], lang } : { words: OPEN.en, lang: 'en' })
