/**
 * Asked only for an address that nothing on the site has: is it an old one that the curators lead elsewhere? Otherwise it is not
 * found, as ever. Not a page `[...gone]`: a page that finds nothing sends "not found" without its words, for a script to write.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { goneTo } from './src/server/gone'

export async function proxy(request: NextRequest) {
  const to = await goneTo(request.nextUrl.pathname)
  return to ? NextResponse.redirect(new URL(to, request.nextUrl), 308) : NextResponse.next()
}

// a constant, as Next asks: every folder of app/ and public/, and files (tests/unit/gone.test.ts compares)
export const config = {
  matcher: ['/((?!(?:_next|admin|api|artworks|audio|brand|decor|deepzoom|e|fonts|gallery|guide|makers|media|models|qr|sutradhar|textures|videos)(?:/|$)|.*\\.(?!html?$|php$|aspx?$)[a-z0-9]+$).+)'],
}
