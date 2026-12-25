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

const done: Answer = [200, { ok: true }]
const refused = (status: number, key: 'said.email' | 'said.password' | 'said.displayName' | 'said.registrations' | 'said.logins' | 'said.taken'): Answer => [status, { error: en[key], key }]

it('points to signing in when the address has an account', async () => {
  const there: Record<string, Answer>[] = [{ [REGISTER]: done, [LOGIN]: wrongLogin }, { [REGISTER]: refused(409, 'said.taken') }]
  for (const answers of there) {
    server(answers)
    assert.equal(await newcomer(), en['auth.notRegistered'])
    assert.equal(useMuseum.getState().user, null)
  }
})

it('says what is wrong when that has nothing to do with an account', async () => {
  const trouble: Answer = [500, { error: 'Something went wrong. Please try again.' }]
  const reasons: [Record<string, Answer>, string][] = [
    [{ [REGISTER]: refused(400, 'said.email') }, en['said.email']],
    [{ [REGISTER]: refused(400, 'said.password') }, en['said.password']],
    [{ [REGISTER]: refused(400, 'said.displayName') }, en['said.displayName']],
    [{ [REGISTER]: refused(429, 'said.registrations') }, en['said.registrations']],
    [{ [REGISTER]: trouble }, en['said.wrong']],
    [{ [REGISTER]: 'no connection' }, en['said.noConnection']],
    [{ [REGISTER]: done, [LOGIN]: refused(429, 'said.logins') }, en['said.logins']],
    [{ [REGISTER]: done, [LOGIN]: trouble }, en['said.wrong']],
    [{ [REGISTER]: done, [LOGIN]: 'no connection' }, en['said.noConnection']],
  ]
  for (const [answers, words] of reasons) {
    server(answers)
    assert.equal(await newcomer(), words)
    assert.equal(useMuseum.getState().user, null)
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
