import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SITE } from '../src/site.ts'

const root = path.resolve(import.meta.dirname, '..')
const PORT = process.env.PORT ?? '3111'
const BASE = `http://127.0.0.1:${PORT}`
const LIMIT = 300_000
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const stop = (s) => {
  throw new Error(s)
}

const settings = fs.readdirSync(root).filter((f) => f.startsWith('.env') && f !== '.env.example')
if (settings.length) {
  console.error(`Not here: ${settings.join(', ')} would be read by the server. Run this in a checkout without settings.`)
  process.exit(2)
}
if (!fs.existsSync(path.join(root, '.next/BUILD_ID'))) {
  console.error('Build first: npm run build')
  process.exit(2)
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-fresh-'))
const file = path.join(dir, 'museum.sqlite')
const kept = Object.fromEntries(['PATH', 'Path', 'HOME', 'USERPROFILE', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR'].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])))
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PORT, '-H', '127.0.0.1'], {
  cwd: root,
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...kept, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', DB_PATH: file, MEDIA_DIR: path.join(dir, 'media'), SUTRADHAR_VALUES: '1' },
})
let ended = false
server.on('exit', () => (ended = true))

const get = async (url) => {
  if (ended) stop('the server has ended')
  const res = await fetch(BASE + url, { headers: { 'user-agent': 'Twitterbot/1.0' }, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) stop(`${url} answers ${res.status}`)
  return res
}
const tag = (html, name) => {
  const line = html.match(/<meta [^>]*>/g)?.find((m) => m.includes(`"${name}"`))
  return line?.match(/content="([^"]*)"/)?.[1]
}
const page = async (lang) => {
  const res = await get(`/gallery${lang ? `?lang=${lang}` : ''}`)
  const html = await res.text()
  return { title: tag(html, 'og:title'), description: tag(html, 'description'), kept: `${res.headers.get('cache-control') ?? ''} ${res.headers.get('x-nextjs-cache') ?? ''}`.trim() }
}
const speed = async () => (await (await get('/api/content')).json()).values?.find((v) => v.key === 'walking.speed')?.json

let db
const publish = (n) => {
  const put = db.prepare('INSERT INTO sd_values VALUES (?, ?, ?, ?)')
  db.exec('BEGIN IMMEDIATE; DELETE FROM sd_values')
  for (const [scope, key, v] of [
    ['museum', 'search.title', `Title ${n}`],
    ['museum', 'search.description', `Description ${n}`],
    ['museum;lang:ur', 'search.title', `Urdu title ${n}`],
    ['museum', 'walking.speed', 1 + n / 10],
  ]) put.run(SITE.id, scope, key, JSON.stringify(v))
  db.exec('COMMIT')
}
const shows = async (n) => {
  const from = Date.now()
  const late = {}
  for (;;) {
    const [en, ur, walk] = [await page(), await page('ur'), await speed()]
    const seen = { title: en.title === `Title ${n}`, description: en.description === `Description ${n}`, 'title in Urdu': ur.title === `Urdu title ${n}`, 'value in the rooms': walk === 1 + n / 10 }
    const after = Date.now() - from
    for (const [k, ok] of Object.entries(seen)) if (ok) late[k] ??= Math.round(after / 1000)
    if (/public|s-maxage|HIT|STALE/i.test(`${en.kept} ${ur.kept}`)) stop(`/gallery may be kept on the way: ${en.kept}`)
    if (Object.values(seen).every(Boolean)) {
      console.log(`Value ${n} shows, seconds after it was published: ${JSON.stringify(late)}. Headers: ${en.kept || 'none'}`)
      return
    }
    if (after > LIMIT) stop(`Value ${n} does not show after ${LIMIT / 60_000} minutes: ${JSON.stringify({ en, ur, walk })}`)
    await wait(2000)
  }
}

try {
  for (let i = 0; ; i++) {
    const health = await get('/api/health').then((r) => r.json()).catch(() => null)
    if (health?.ok) {
      if (health.db !== 'sqlite') stop(`the server speaks to ${health.db}, not to the stand-in`)
      break
    }
    if (ended || i > 60) stop('the server does not answer')
    await wait(1000)
  }
  db = new DatabaseSync(file)
  db.exec('PRAGMA busy_timeout = 5000; CREATE TABLE sd_values (museum TEXT, scope TEXT, key TEXT, json TEXT)')
  for (const n of [1, 2, 3]) {
    publish(n)
    await shows(n)
  }
} catch (e) {
  console.error(`FAILED: ${e.message}`)
  process.exitCode = 1
} finally {
  db?.close()
  if (!ended) {
    server.kill()
    await Promise.race([new Promise((r) => server.once('exit', r)), wait(5000)])
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
}
process.exit()
