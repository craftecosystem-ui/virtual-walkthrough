import { isLang } from './core'

/** The way to a page of this site in the language `q`. English, and a page that asked for no language, leave the link as it is. */
export const linkIn = (q: unknown) => (href: string) => {
  if (!isLang(q) || q === 'en' || !href.startsWith('/')) return href
  const [path, hash] = href.split('#')
  return `${path}${path.includes('?') ? '&' : '?'}lang=${q}${hash ? `#${hash}` : ''}`
}
