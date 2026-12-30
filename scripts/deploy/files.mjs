/**
 * The museum's large files (LARGE in src/museum/utils/store.ts: pictures of the works, models, films), served from the museums' store.
 * They stay in the site's own deployment as well: if the store does not answer a visitor, they come from there.
 *   node scripts/deploy/files.mjs name    the release these files belong to: a hash of their names and contents
 *   node scripts/deploy/files.mjs dry     has the same copy commands say what they would send, and compares. Sends nothing; needs the
 *                                         aws command, but no key and no setting
 *   node scripts/deploy/files.mjs send    copies them to s3://S3_BUCKET/hand-block/assets/<release>/, then does `check`, and only then
 *                                         writes complete.json there: from then on the release is closed. Broken off, it is run again
 *   node scripts/deploy/files.mjs check   fetches every file as a visitor's browser would and compares its fingerprint and its head. No key
 *   node scripts/deploy/files.mjs build   before `next build`: asks the store for every file and notes the address in files.json, which
 *                                         next.config.ts reads. For production one that is missing or another STOPS the build, and the site
 *                                         that is live stays live. A preview, a build without S3_PUBLIC_BASE_URL (GitHub's checks, a laptop)
 *                                         and FILES=inside go without the store
 * Four live museums share the bucket, and S3_PREFIX is the same here and in the clay pavilion: so these files have a folder of their own,
 * whatever S3_PREFIX says, and `send` can only add. Every command goes through refused(), and carries --no-overwrite, with which the
 * bucket itself refuses a name that is taken.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { LARGE } from '../../src/museum/utils/store.ts'

const FOLDER = 'hand-block/assets/'
const YEAR = 'public, max-age=31536000, immutable'
const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', glb: 'model/gltf-binary', webm: 'video/webm' }
const NOTE = 'files.json'
const { S3_BUCKET, S3_PUBLIC_BASE_URL = '' } = process.env
const sha = (b) => createHash('sha256').update(b).digest('hex')
const kind = (f) => path.extname(f).slice(1)
const mb = (n) => (n / 1e6).toFixed(1)

/** Every file that is sent, by its address on the site, with the fingerprint of what a visitor must get. */
export function read(dir = 'public') {
  const all = fs.readdirSync(dir, { recursive: true }).map((f) => `/${f.split(path.sep).join('/')}`)
  return new Map(all.filter((f) => LARGE.test(f)).sort().map((f) => {
    const b = fs.readFileSync(dir + f)
    return [f, { size: b.length, sha: sha(b) }]
  }))
}
export function releaseOf(files) {
  const h = createHash('sha256')
  for (const [f, x] of files) h.update(`${f}\0${x.sha}\0`)
  return h.digest('hex').slice(0, 12)
}
/** Why this command must not be run, or nothing. `at`: this release's own folder in the bucket. */
export function refused([verb, from, to, ...flags], at) {
  if (verb !== 'cp') return `"${verb}" is not a copy: files are only ever added`
  if (/^s3:/.test(from)) return 'it would copy out of the bucket'
  const key = /^s3:\/\/[^/]+\/(.*)$/.exec(to)?.[1]
  if (!key || !/^hand-block\/assets\/[0-9a-f]{12}\/$/.test(at) || !key.startsWith(at) || !/^(artworks|models\/opt\/cc0|models\/team|videos|complete\.json)$/.test(key.slice(at.length))) return `${to} is not inside this release's own folder under ${FOLDER}`
  if (!flags.includes('--no-overwrite')) return 'it could overwrite a file that is there'
  return ''
}
function copy(from, to, flags, at, dry = false) {
  const a = ['cp', from, to, ...flags, '--cache-control', YEAR, '--no-overwrite', ...(dry ? [] : ['--only-show-errors'])]
  const no = refused(a, at)
  if (no) throw new Error(`REFUSED: aws s3 ${a.slice(0, 3).join(' ')}: ${no}`)
  return spawnSync('aws', ['s3', ...a, ...(dry ? ['--dryrun', '--no-sign-request'] : [])], dry ? { encoding: 'utf8', maxBuffer: 1e8 } : { stdio: 'inherit' })
}
/** One copy for each folder and kind: each kind is sent with its own type. */
function groups(files) {
  const all = new Map()
  for (const [f, x] of files) {
    const dir = path.posix.dirname(f).slice(1)
    const g = all.get(`${dir} ${kind(f)}`) ?? { dir, kind: kind(f), n: 0, size: 0 }
    g.n++
    g.size += x.size
    all.set(`${dir} ${kind(f)}`, g)
  }
  return [...all.values()].map((g) => ({ ...g, flags: ['--recursive', '--exclude', '*', '--include', `*.${g.kind}`, '--content-type', TYPES[g.kind]] }))
}
/** So many at once. */
async function each(list, n, f) {
  const l = [...list]
  await Promise.all(Array.from({ length: n }, async () => { while (l.length) await f(l.shift()) }))
}
async function ask(url, o = {}) {
  let e
  for (let k = 0; k < 3; k++) {
    if (k) await new Promise((ok) => setTimeout(ok, 1000 * k))
    try {
      const r = await fetch(url, { ...o, headers: { origin: 'https://hand-block-museum.vercel.app', ...o.headers } })
      if (r.status < 500) return r
      e = new Error(`answers ${r.status}`)
    } catch (x) {
      e = x
    }
  }
  throw e
}
/** What is wrong with the head of an answer: a browser must be let have it, know what it is, and keep it. */
export function askew(f, r) {
  const h = (k) => r.headers.get(k) ?? ''
  if (r.status !== 200) return [`${f}: the store answers ${r.status}`]
  const out = []
  if (h('content-type').split(';')[0] !== TYPES[kind(f)]) out.push(`${f}: its type is "${h('content-type')}"`)
  if (h('content-encoding')) out.push(`${f}: packed on the way with "${h('content-encoding')}"`)
  if (h('access-control-allow-origin') !== '*') out.push(`${f}: no other address may read it`)
  if (!/immutable/.test(h('cache-control'))) out.push(`${f}: not kept for a year`)
  return out
}
/** All of it, fetched and compared; and a part of each film, as a player asks for it. */
async function compare(files, at) {
  const bad = []
  let got = 0
  await each(files, 6, async ([f, x]) => {
    try {
      const r = await ask(at + f)
      const head = askew(f, r)
      if (head.length) return void bad.push(...head)
      if (sha(Buffer.from(await r.arrayBuffer())) !== x.sha) return void bad.push(`${f}: another file lies there`)
      if (kind(f) === 'webm') {
        const part = await ask(at + f, { headers: { range: 'bytes=100-199' } })
        if (part.status !== 206 || (await part.arrayBuffer()).byteLength !== 100) return void bad.push(`${f}: not to be had in parts`)
      }
      got++
    } catch (e) {
      bad.push(`${f}: ${e.message}`)
    }
  })
  return { bad, got }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const what = process.argv[2]
  const files = read()
  const release = releaseOf(files)
  const own = `${FOLDER}${release}/`
  const at = `${S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${FOLDER}${release}`
  const total = mb([...files.values()].reduce((n, x) => n + x.size, 0))
  const complete = async () => {
    const r = await ask(`${at}/complete.json`)
    return r.status === 200 ? { told: await r.json() } : { why: `the store answers ${r.status} for its complete.json` }
  }
  const others = (told) => [...new Set([...files.keys(), ...Object.keys(told)])].filter((f) => told[f]?.sha !== files.get(f)?.sha)
  if (!files.size) throw new Error('no files')
  if (what === 'name') console.log(release)
  else if (what === 'dry') {
    const bad = []
    const sent = new Map()
    for (const g of groups(files)) {
      const r = copy(`public/${g.dir}`, `s3://dry-run/${own}${g.dir}`, g.flags, own, true)
      if (r.status !== 0) throw new Error(`the aws command: ${r.error?.message ?? r.stderr}`)
      const l = [...r.stdout.matchAll(/^\(dryrun\) upload: .* to (s3:\S+)\s*$/gm)].map((m) => m[1])
      for (const m of l) sent.set(m, (sent.get(m) ?? 0) + 1)
      console.log(`${String(l.length).padStart(4)} files  ${mb(g.size).padStart(6)} MB  ${TYPES[g.kind].padEnd(18)} ${own}${g.dir}/`)
    }
    for (const f of files.keys()) if (sent.get(`s3://dry-run/${own}${f.slice(1)}`) !== 1) bad.push(`${f}: would be sent ${sent.get(`s3://dry-run/${own}${f.slice(1)}`) ?? 0} times`)
    if (sent.size !== files.size) bad.push(`${sent.size} would be sent, here are ${files.size}`)
    const mine = `s3://b/${own}artworks`
    const NEVER = [
      ['rm', mine],
      ['mv', 'public/artworks', mine, '--no-overwrite'],
      ['sync', 'public/artworks', mine, '--delete'],
      ['cp', 's3://b/x', mine, '--no-overwrite'],
      ['cp', 'public/artworks', mine],
      ...['clay/assets/x/artworks', 'artworks', 'stone/assets/000000000000/world', 'hand-block/assets/000000000000/artworks', `${own}../../other`, `${own}brand`].map((k) => ['cp', 'public/artworks', `s3://b/${k}`, '--no-overwrite']),
    ]
    for (const a of NEVER) if (!refused(a, own)) bad.push(`the guard would let this through: ${a.join(' ')}`)
    console.log(`release ${release}: ${files.size} files, ${total} MB, to <bucket>/${own}. Nothing was sent; ${NEVER.length} commands that must never run are ${bad.some((b) => /guard/.test(b)) ? 'NOT all' : 'all'} refused`)
    if (bad.length) {
      console.error(bad.join('\n'))
      process.exit(1)
    }
  } else if (what === 'send') {
    if (!S3_BUCKET || !S3_PUBLIC_BASE_URL) throw new Error('S3_BUCKET and S3_PUBLIC_BASE_URL are needed')
    const c = await complete()
    if (c.told) {
      if (others(c.told).length) throw new Error(`REFUSED: release ${release} is closed and in use, and holds other files`)
      console.log(`release ${release}: already in the store`)
      process.exit(0)
    }
    for (const g of groups(files))
      if (copy(`public/${g.dir}`, `s3://${S3_BUCKET}/${own}${g.dir}`, g.flags, own).status !== 0) {
        console.error('the copy ended with an error; what is there stays, and the same command goes on from it')
        process.exit(1)
      }
    const { bad, got } = await compare(files, at)
    if (bad.length) {
      console.error(`${bad.join('\n')}\nNOT closed: ${got} of ${files.size} files are as they should be. No build uses this release.`)
      process.exit(1)
    }
    fs.writeFileSync('complete.json', JSON.stringify(Object.fromEntries(files)))
    const ok = copy('complete.json', `s3://${S3_BUCKET}/${own}complete.json`, ['--content-type', 'application/json'], own).status === 0
    fs.rmSync('complete.json')
    if (!ok) process.exit(1)
    console.log(`release ${release}: ${files.size} files sent, fetched again and found the same`)
  } else if (what === 'check') {
    if (!S3_PUBLIC_BASE_URL) throw new Error('S3_PUBLIC_BASE_URL is needed')
    const c = await complete()
    const { bad, got } = c.told ? await compare(files, at) : { bad: [c.why], got: 0 }
    if (c.told) bad.push(...others(c.told).map((f) => `${f}: not the same on the store's list`))
    if (bad.length) {
      console.error(`release ${release}:\n${bad.slice(0, 20).join('\n')}\nRun "node scripts/deploy/files.mjs send" first (docs/BACKEND.md).`)
      process.exit(1)
    }
    console.log(`release ${release}: ${got} files, all the same`)
  } else if (what === 'build') {
    fs.rmSync(NOTE, { force: true })
    const production = process.env.VERCEL_ENV === 'production'
    if (process.env.FILES === 'inside' || (!S3_PUBLIC_BASE_URL && !production)) {
      console.log('large files: from the site alone')
      process.exit(0)
    }
    let bad = []
    if (!S3_PUBLIC_BASE_URL) bad = ['S3_PUBLIC_BASE_URL is not set']
    else
      try {
        const c = await complete()
        bad = c.told ? others(c.told).map((f) => `${f}: not the same on the store's list`) : [c.why]
        if (!bad.length)
          await each(files, 16, async ([f, x]) => {
            try {
              const r = await ask(at + f, { method: 'HEAD' })
              bad.push(...askew(f, r))
              if (r.status === 200 && Number(r.headers.get('content-length')) !== x.size) bad.push(`${f}: ${r.headers.get('content-length')} bytes lie there, not ${x.size}`)
            } catch (e) {
              bad.push(`${f}: ${e.message}`)
            }
          })
      } catch (e) {
        bad = [`the store does not answer (${e.message})`]
      }
    if (!bad.length) {
      fs.writeFileSync(NOTE, JSON.stringify({ at }))
      console.log(`large files: from the store, release ${release}, ${files.size} files, all there; and in the deployment, for when it does not answer`)
    } else if (process.env.VERCEL_ENV === 'preview') console.log(`large files: from the site alone in this preview (${bad[0]})`)
    else {
      console.error(`STOPPED: the large files of release ${release} are not whole in the store:\n${bad.slice(0, 20).join('\n')}\nRun "node scripts/deploy/files.mjs send" first, then build again (docs/BACKEND.md). The site that is live is not changed.\nTo build without the store, set FILES=inside.`)
      process.exitCode = 1
    }
  } else throw new Error('name, dry, send, check or build')
}
