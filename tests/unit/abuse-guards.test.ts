/**
 * Request guards behind the public abuse limits: which address counts as the client's, and the body size cap
 * that must stop a read as soon as the limit is crossed.
 *
 * npm test
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'museum-guards-'))
process.env.DB_PATH = path.join(dir, 'museum.sqlite')
process.env.MEDIA_DIR = path.join(dir, 'media')

const { clientIp, readBodyText } = await import('../../src/server/http')
const { HttpError } = await import('../../src/server/util')

const withHeaders = (h: Record<string, string>) => new Request('http://museum.test/api/x', { headers: h })

describe('clientIp', () => {
  const spoof = { 'x-forwarded-for': '6.6.6.6, 203.0.113.9', 'x-real-ip': '7.7.7.7' }

  it('ignores client-supplied forwarding headers when no proxy is trusted', () => {
    assert.equal(clientIp(withHeaders(spoof), { vercel: false, proxy: false }), 'local')
  })

  it('takes the last hop added by a trusted proxy, not the first value the client chose', () => {
    assert.equal(clientIp(withHeaders(spoof), { vercel: false, proxy: true }), '203.0.113.9')
  })

  it('uses the platform header on Vercel', () => {
    assert.equal(clientIp(withHeaders({ ...spoof, 'x-vercel-forwarded-for': '198.51.100.4' }), { vercel: true, proxy: false }), '198.51.100.4')
  })
})

describe('readBodyText', () => {
  const post = (body: string, headers: Record<string, string> = {}) => new Request('http://museum.test/api/x', { method: 'POST', body, headers })

  it('returns a body within the limit', async () => {
    assert.equal(await readBodyText(post('{"a":1}'), 100), '{"a":1}')
  })

  it('refuses a body over the limit with 413', async () => {
    await assert.rejects(readBodyText(post('x'.repeat(101)), 100), (e: unknown) => e instanceof HttpError && e.status === 413)
  })

  it('refuses a declared length over the limit before reading anything', async () => {
    await assert.rejects(readBodyText(post('x', { 'content-length': '101' }), 100), (e: unknown) => e instanceof HttpError && e.status === 413)
  })

  it('counts bytes, not characters', async () => {
    await assert.rejects(readBodyText(post('é'.repeat(60)), 100), (e: unknown) => e instanceof HttpError && e.status === 413)
  })
})
