/**
 * Whether the page that is open is older than the one the site sends now (ServiceWorkerRegistration.tsx asks).
 *
 * A new worker does not mean that: pages come from the network first, so whoever opens the museum after a release has the new page at
 * once and only the worker behind it is the old one. A page is old when it stood open while the release was made.
 */
const SCRIPT = /<script\b[^>]*?\bsrc="([^"]+)"/g
const nameOf = (src: string) => src.replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '')

/** True when every script the site now sends with this page is one this page has. A script's name changes with what is in it. */
export function sameRelease(html: string, scripts: Iterable<string>): boolean {
  const sent = [...html.matchAll(SCRIPT)].map((m) => nameOf(m[1])).filter((n) => n.includes('/_next/static/')), here = new Set([...scripts].map(nameOf))
  return sent.every((n) => here.has(n)) // an answer without any script is no page of this site and says nothing
}

/** Asks the site once more, past every store, for the page that was opened first. Without an answer, or sent elsewhere, nothing is said. */
export async function pageIsOld(page: string): Promise<boolean> {
  try {
    const res = await fetch(page, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    return res.ok && !res.redirected && !sameRelease(await res.text(), Array.from(document.scripts, (s) => s.src))
  } catch { return false }
}
