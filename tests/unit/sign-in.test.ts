/**
 * Who has a role, and what a stranger can learn at the door:
 *  - a role given by hand or by the access list counts only for a verified address, also when an older rule stored it;
 *  - when a Google account changes its address, the role of the old address does not go on;
 *  - registering says and does the same whether or not the address has an account, and changes nothing on one that exists.
 *
 * Google's own check of the token is not tried here: `googleAccount` takes what is left after it.
 *
 * npm test
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, describe, it } from 'node:test'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'museum-sign-in-'))
process.env.DB_PATH = path.join(dir, 'museum.sqlite')
process.env.MEDIA_DIR = path.join(dir, 'media')
process.env.MASTER_ADMIN_EMAILS = 'master.door@example.org'
for (const k of ['DATABASE_URL', 'USE_REMOTE', 'S3_BUCKET', 'VERCEL', 'NEXT_PUBLIC_LIVE_ROOM', 'ERROR_SAMPLE_RATE', 'MASTER_ADMIN_EMAIL', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) delete process.env[k]

const { services } = await import('../../src/server/services')
const auth = await import('../../src/server/auth')
const door = await import('../../src/server/handlers/auth')
const users = await import('../../src/server/handlers/users')
type Db = import('../../src/server/db').Db
type UserRow = import('../../src/server/auth').UserRow

let db: Db
before(async () => { db = (await services()).db })
after(async () => {
  await db.close()
  fs.rmSync(dir, { recursive: true, force: true })
})
beforeEach(async () => {
  for (const t of ['sessions', 'users', 'access_list', 'audit_log']) await db.run(`DELETE FROM ${t}`)
})

type Handler<P> = (req: Request, ctx?: { params: Promise<P> }) => Promise<Response>
async function call<P = Record<string, never>>(handler: Handler<P>, method: string, url: string, o: { body?: unknown; cookie?: string; params?: P } = {}) {
  const headers: Record<string, string> = { ...(o.body === undefined ? {} : { 'content-type': 'application/json' }), ...(o.cookie ? { cookie: o.cookie } : {}) }
  const res = await handler(new Request(`http://museum.test${url}`, { method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) }), {
    params: Promise.resolve((o.params ?? {}) as P),
  })
  return { status: res.status, text: await res.text(), cookie: res.headers.get('set-cookie') }
}
const row = async (id: string) => (await auth.getUserRow(db, id)) as UserRow
const byEmail = async (email: string) => (await db.one<UserRow>('SELECT * FROM users WHERE email = $1', [email])) as UserRow
const allow = (pattern: string, role: 'curator' | 'admin') =>
  db.run("INSERT INTO access_list (pattern, role, note, created_by, created_at, updated_at) VALUES ($1, $2, '', 'test', 'now', 'now')", [pattern, role])
async function cookieOf(id: string) {
  const h = new Headers()
  await auth.startSession(db, h, id)
  return h.get('set-cookie')!.split(';')[0]
}
const roleSeen = async (cookie: string) => (JSON.parse((await call(door.session, 'GET', '/api/auth/session', { cookie })).text) as { user: { role: string } | null }).user?.role

describe('a role needs a verified address', () => {
  it('counts no role for an unverified address, whoever gave it, and both ways of computing agree', async () => {
    await allow('@listed.example.org', 'admin')
    const list = await auth.loadAccessList(db)
    for (const email of ['a@listed.example.org', 'a@else.example.org', 'master.door@example.org']) {
      for (const manual_role of [null, 'curator', 'admin'] as const) {
        for (const email_verified of [0, 1]) {
          const u = { email, manual_role, email_verified }
          const role = await auth.computeRole(db, u)
          assert.equal(auth.computeRoleFromList(list, u), role)
          if (!email_verified) assert.equal(role, 'visitor', `${email} ${manual_role}`)
        }
      }
    }
    assert.equal(await auth.computeRole(db, { email: 'a@else.example.org', manual_role: 'curator', email_verified: 1 }), 'curator')
    assert.equal(await auth.computeRole(db, { email: 'master.door@example.org', manual_role: null, email_verified: 1 }), 'master')
  })

  it('does not trust a role another museum stored for an unverified address', async () => {
    const u = await auth.createUser(db, 'old.rule@example.org', 'a password here', 'Old rule', { manualRole: 'admin' })
    await db.run("UPDATE users SET role = 'admin' WHERE id = $1", [u.id])
    const cookie = await cookieOf(u.id)
    assert.equal(await roleSeen(cookie), 'visitor')
    assert.equal((await call(users.listUsers, 'GET', '/api/admin/users', { cookie })).status, 403)
  })

  it('keeps a role an admin gives to an unverified address waiting, and starts it when Google verifies the address', async () => {
    const admin = await auth.createUser(db, 'admin.door@example.org', null, 'Admin', { manualRole: 'admin', emailVerified: true })
    const stranger = await auth.createUser(db, 'colleague@example.org', 'the stranger chose it', 'Colleague')
    const strangers = await cookieOf(stranger.id)
    const res = await call(users.patchUser, 'PATCH', `/api/admin/users/${stranger.id}`, { cookie: await cookieOf(admin.id), body: { role: 'curator' }, params: { id: stranger.id } })
    assert.equal(res.status, 200)
    const seen = JSON.parse(res.text) as { role: string; manualRole: string; emailVerified: boolean }
    assert.deepEqual([seen.role, seen.manualRole, seen.emailVerified], ['visitor', 'curator', false])
    assert.equal(await roleSeen(strangers), 'visitor')

    const owner = await door.googleAccount(db, { sub: 'g-colleague', email: 'colleague@example.org', name: 'Colleague' })
    assert.equal(owner?.id, stranger.id)
    assert.equal((await auth.recordSignIn(db, stranger.id)).role, 'curator')
    assert.equal(await roleSeen(strangers), undefined) // whoever registered it is signed out, and the password is gone
    assert.equal((await row(stranger.id)).password_hash, '')
  })
})

describe('a Google account whose address changed', () => {
  it('follows the address, ends the role given by hand to the old one, and says so in the log', async () => {
    const u = await auth.createUser(db, 'before@example.org', null, 'Somebody', { manualRole: 'admin', emailVerified: true, googleSub: 'g-1' })
    const cookie = await cookieOf(u.id)
    assert.equal(await roleSeen(cookie), 'admin')
    assert.equal((await door.googleAccount(db, { sub: 'g-1', email: 'after@example.org', name: '' }))?.id, u.id)
    assert.equal((await auth.recordSignIn(db, u.id)).role, 'visitor')
    const now = await row(u.id)
    assert.deepEqual([now.email, now.manual_role, Number(now.email_verified)], ['after@example.org', null, 1])
    assert.equal(await roleSeen(cookie), 'visitor')
    assert.equal((await db.query("SELECT id FROM audit_log WHERE action = 'users.role'")).length, 1)
  })

  it('goes by the access list for the new address only', async () => {
    await allow('before@example.org', 'admin')
    await allow('@new.example.org', 'curator')
    const u = await auth.createUser(db, 'before@example.org', null, 'Somebody', { emailVerified: true, googleSub: 'g-1' })
    assert.equal(u.role, 'admin')
    await door.googleAccount(db, { sub: 'g-1', email: 'somebody@new.example.org', name: '' })
    assert.equal((await auth.recordSignIn(db, u.id)).role, 'curator')
  })

  it('comes to the account the new address has already; the one left behind has no role, by password or by an open session', async () => {
    const old = await auth.createUser(db, 'before@example.org', 'the old password', 'Old', { manualRole: 'admin', emailVerified: true, googleSub: 'g-1' })
    const next = await auth.createUser(db, 'after@example.org', 'somebody else chose it', 'New')
    const [open, strangers] = [await cookieOf(old.id), await cookieOf(next.id)]
    assert.equal((await door.googleAccount(db, { sub: 'g-1', email: 'after@example.org', name: '' }))?.id, next.id)
    assert.equal((await auth.recordSignIn(db, next.id)).role, 'visitor')
    assert.equal(await roleSeen(open), 'visitor')
    assert.equal(await roleSeen(strangers), undefined)
    const back = await call(door.login, 'POST', '/api/auth/login', { body: { email: 'before@example.org', password: 'the old password' } })
    assert.equal((JSON.parse(back.text) as { role: string }).role, 'visitor')
    // the next time it is known by the link
    assert.equal((await door.googleAccount(db, { sub: 'g-1', email: 'after@example.org', name: '' }))?.id, next.id)
    // and whoever has the old address now can still prove it
    assert.equal((await door.googleAccount(db, { sub: 'g-2', email: 'before@example.org', name: '' }))?.id, old.id)
  })

  it('is refused when the new address belongs to another Google account, with nothing changed, and comes in again with the old address', async () => {
    const old = await auth.createUser(db, 'before@example.org', 'the old password', 'Old', { manualRole: 'admin', emailVerified: true, googleSub: 'g-1' })
    await auth.createUser(db, 'after@example.org', null, 'New', { emailVerified: true, googleSub: 'g-2' })
    const open = await cookieOf(old.id)
    const rows = () => db.query('SELECT * FROM users ORDER BY email')
    const was = await rows()
    for (let i = 0; i < 2; i++) await assert.rejects(door.googleAccount(db, { sub: 'g-1', email: 'after@example.org', name: '' }), { status: 409 })
    assert.deepEqual(await rows(), was)
    assert.equal(await roleSeen(open), 'admin')
    assert.equal((await door.googleAccount(db, { sub: 'g-1', email: 'before@example.org', name: '' }))?.id, old.id)
    assert.equal((await auth.recordSignIn(db, old.id)).role, 'admin')
  })

  it('leaves no half state when moving the link fails in the middle', async () => {
    await auth.createUser(db, 'before@example.org', null, 'Old', { manualRole: 'admin', emailVerified: true, googleSub: 'g-1' })
    await auth.createUser(db, 'after@example.org', 'somebody chose it', 'New')
    const rows = () => db.query('SELECT * FROM users ORDER BY email')
    const was = await rows()
    const broken: Db = {
      dialect: db.dialect,
      query: (sql, params) => db.query(sql, params),
      one: (sql, params) => db.one(sql, params),
      run: (sql, params) => db.run(sql, params),
      close: () => db.close(),
      tx: (fn) =>
        db.tx((q) =>
          fn({
            query: (sql, params) => q.query(sql, params),
            one: (sql, params) => q.one(sql, params),
            run: (sql, params) => (sql.includes('google_sub = $1') ? Promise.reject(new Error('the line is down')) : q.run(sql, params)),
          }),
        ),
    }
    await assert.rejects(door.googleAccount(broken, { sub: 'g-1', email: 'after@example.org', name: '' }), /the line is down/)
    assert.deepEqual(await rows(), was)
  })

  it('changes nothing while the address stays the same', async () => {
    const u = await auth.createUser(db, 'same@example.org', 'kept password', 'Same', { manualRole: 'curator', emailVerified: true, googleSub: 'g-1' })
    const was = await row(u.id)
    await door.googleAccount(db, { sub: 'g-1', email: 'same@example.org', name: 'Another name' })
    assert.deepEqual(await row(u.id), was)
  })
})

describe('registering', () => {
  const register = (email: string, password = 'a long password') => call(door.register, 'POST', '/api/auth/register', { body: { email, password, displayName: 'Visitor' } })

  it('gives the same answer for a new address, one with a password and one with Google only, and signs nobody in', async () => {
    await auth.createUser(db, 'has.password@example.org', 'their own password', 'One')
    await auth.createUser(db, 'has.google@example.org', null, 'Two', { emailVerified: true, googleSub: 'g-3', manualRole: 'curator' })
    const was = await db.query('SELECT * FROM users ORDER BY email')
    const answers = [await register('has.password@example.org'), await register('Has.Google@example.org'), await register('nobody.yet@example.org')]
    for (const a of answers) assert.deepEqual(a, { status: 200, text: '{"ok":true}', cookie: null })
    assert.deepEqual(await db.query("SELECT * FROM users WHERE email <> 'nobody.yet@example.org' ORDER BY email"), was)
    assert.equal((await db.query('SELECT 1 FROM sessions')).length, 0)
    const made = await byEmail('nobody.yet@example.org')
    assert.deepEqual([made.role, Number(made.email_verified)], ['visitor', 0])
  })

  it('lets the new visitor in with what they typed, and nobody into an account that was there', async () => {
    await auth.createUser(db, 'has.password@example.org', 'their own password', 'One')
    for (const [email, status] of [['fresh@example.org', 200], ['has.password@example.org', 401]] as const) {
      await register(email)
      assert.equal((await call(door.login, 'POST', '/api/auth/login', { body: { email, password: 'a long password' } })).status, status)
    }
  })

  it('says what is wrong with what was typed, alike whether or not the address has an account', async () => {
    await auth.createUser(db, 'has.password@example.org', 'their own password', 'One')
    const [there, not] = [await register('has.password@example.org', 'short'), await register('nobody.yet@example.org', 'short')]
    assert.equal(there.status, 400)
    assert.deepEqual(there, not)
    assert.equal((JSON.parse(there.text) as { key: string }).key, 'said.password')
  })

  it('gives the same answer when two register the same address at once', async () => {
    const both = await Promise.all([register('twice@example.org'), register('twice@example.org')])
    for (const a of both) assert.deepEqual([a.status, a.text], [200, '{"ok":true}'])
    assert.equal((await db.query("SELECT id FROM users WHERE email = 'twice@example.org'")).length, 1)
  })
})
