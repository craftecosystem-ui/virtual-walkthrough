/** Where an address has gone that the site no longer has: the curators' "Old addresses that lead to new ones" (Sutradhar). null: nobody says. */
import 'server-only'
import { settingIn } from '../museum/sutradhar/settings'
import { settled } from './sutradhar'

const plain = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

export async function goneTo(address: string): Promise<string | null> {
  const at = plain(address)
  for (const line of settingIn(await settled(), 'search', 'forward', {})) {
    const [from, to, more] = line.trim().split(/\s+/)
    // only to a page of this site, and never to itself
    if (from === at && to !== at && !more && /^\/(?![/\\])/.test(to ?? '')) return to
  }
  return null
}
