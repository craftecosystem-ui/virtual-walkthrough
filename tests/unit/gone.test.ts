/** Old addresses (proxy.ts): asked only where nothing of the site is; every folder of app/ and public/ is left alone. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { it } from 'node:test'
import { unstable_doesMiddlewareMatch as asked } from 'next/experimental/testing/server'
import { config } from '../../proxy'

const ask = (url: string) => asked({ config, nextConfig: {}, url })
const names = (dir: string) => execFileSync('git', ['ls-tree', '--name-only', `HEAD:${dir}`], { encoding: 'utf8' }).split('\n').filter(Boolean)

it('is not asked for anything the site has', () => {
  const pages = names('app').filter((n) => !/[.[]/.test(n) && n !== 'landing'), files = names('public')
  assert.ok(pages.includes('gallery'))
  for (const n of [...pages, ...files, '_next', 'sutradhar', 'deepzoom']) for (const p of n.includes('.') ? [n] : [n, `${n}/a`, `${n}/a/b.png`]) assert.equal(ask(`/${p}`), false, p)
  for (const p of ['/', '/robots.txt', '/sitemap.xml', '/favicon.ico', '/x/y.webp']) assert.equal(ask(p), false, p)
})
it('is asked for an address nobody knows, also one of an old site', () => {
  for (const p of ['/old-page', '/old/page', '/galleries', '/index.html', '/about.php', '/e-mail']) assert.equal(ask(p), true, p)
})
