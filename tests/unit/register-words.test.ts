import assert from 'node:assert/strict'
import { afterEach, it } from 'node:test'
import { register, signIn } from '../../src/museum/api/social'
import { en } from '../../src/museum/i18n/en'
import { useMuseum } from '../../src/museum/state/store'

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
  useMuseum.getState().setUser(null)
})

type Answer = [status: number, body: unknown] | 'no connection'
const wrongLogin: Answer = [401, { error: en['said.wrongLogin'], key: 'said.wrongLogin' }]
function server(answers: Record<string, Answer>) {
  globalThis.fetch = async (url) => {
    const a: Answer = answers[String(url)] ?? [404, { error: 'Not found' }]
    if (a === 'no connection') throw new TypeError('fetch failed')
    return new Response(JSON.stringify(a[1]), { status: a[0], headers: { 'content-type': 'application/json' } })
  }
}
const REGISTER = '/api/auth/register'
const LOGIN = '/api/auth/login'
const newcomer = () => register('somebody@example.org', 'a long password', 'Somebody')

it('says one and the same when registering fails, whatever the reason', async () => {
  const done: Answer = [200, { ok: true }]
  const reasons: Record<string, Record<string, Answer>> = {
    'the address has an account': { [REGISTER]: done, [LOGIN]: wrongLogin },
    'the address is not one': { [REGISTER]: [400, { error: en['said.email'], key: 'said.email' }] },
    'too many': { [REGISTER]: [429, { error: en['said.registrations'], key: 'said.registrations' }] },
    'too many, at the second step': { [REGISTER]: done, [LOGIN]: [429, { error: en['said.logins'], key: 'said.logins' }] },
    'the server is in trouble': { [REGISTER]: [500, { error: 'Something went wrong. Please try again.' }] },
    'no connection': { [REGISTER]: 'no connection' },
  }
  for (const [why, answers] of Object.entries(reasons)) {
    server(answers)
    assert.equal(await newcomer(), en['auth.notRegistered'], why)
    assert.equal(useMuseum.getState().user, null, why)
  }
})

it('keeps the words of a failed sign-in', async () => {
  server({ [LOGIN]: wrongLogin })
  assert.equal(await signIn('somebody@example.org', 'another password'), en['said.wrongLogin'])
})

it('lets a newcomer in without a word', async () => {
  const user = { id: 'u', email: 'somebody@example.org', displayName: 'Somebody', role: 'visitor' }
  server({ [REGISTER]: [200, { ok: true }], [LOGIN]: [200, user], '/api/me/favorites': [200, []] })
  assert.equal(await newcomer(), null)
  assert.equal(useMuseum.getState().user?.id, 'u')
})
