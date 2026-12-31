/**
 * A line held back to so many megabits a second for everything a browser asks for, its service worker included; `70/16`: a line of
 * 70 on which the site's own host brings 16; 0: as it comes. The browser goes through this small door (`args`), which lets so many
 * bytes pass together. A build on this machine is served the same way, and beside it the door plays the museum's store: another
 * host (STORE), from the files in public/. CDN=refuse|hang|missing|cut: the store lets nobody in, says nothing for ever, has not
 * one of the files, or breaks off in the middle of each. `took` counts the bytes that came from each host, `asked` the files.
 */
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'

const TYPES = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.webm': 'video/webm' }
export const STORE = 'http://127.0.0.1:3997/hand-block/assets/000000000000'
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

export async function slow(line, base, how = process.env.CDN ?? '', port = 3998) {
  const [all, own] = String(line).split('/').map(Number)
  const site = new URL(base).host
  const took = {}
  const asked = { store: [], site: [] }
  const pipe = (megabits) => {
    let rate = (megabits * 1e6) / 8
    let due = 0
    const pass = async (n) => {
      if (!rate) return
      const now = performance.now()
      due = Math.max(due, now - 60 /* a clock that rings late does not make the line slower */) + (n / rate) * 1000
      if (due > now + 2) await wait(due - now)
    }
    pass.change = (m) => { rate = (m * 1e6) / 8 }
    return pass
  }
  const whole = pipe(all)
  const siteOnly = pipe(own || 0)
  const send = async (b, to, host) => {
    for (let i = 0; i < b.length && !to.destroyed; i += 16384) {
      const k = b.subarray(i, i + 16384)
      if (host === site) await siteOnly(k.length)
      await whole(k.length)
      took[host] = (took[host] ?? 0) + k.length
      if (!to.destroyed && !to.write(k))
        await new Promise((ok) => {
          const go = () => {
            to.off('drain', go)
            to.off('close', go)
            ok()
          }
          to.on('drain', go)
          to.on('close', go)
        })
    }
  }
  const store = async (q, r, url) => {
    const at = new URL(STORE).pathname
    const file = url.pathname.startsWith(`${at}/`) ? path.join('public', decodeURIComponent(url.pathname.slice(at.length))) : ''
    // one byte: only a question whether the store is there
    if (q.headers.range !== 'bytes=0-0') asked.store.push(url.pathname.slice(at.length))
    if (how === 'refuse') return q.socket.destroy()
    if (how === 'hang') return
    const open = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Length, Content-Range, Accept-Ranges, ETag' }
    if (how === 'missing' || !file || !fs.existsSync(file)) {
      r.writeHead(403, open)
      return r.end()
    }
    const b = await fs.promises.readFile(file)
    const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? '')
    const from = m ? +m[1] : 0
    const to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
    r.writeHead(m ? 206 : 200, {
      ...open,
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'content-length': to - from + 1,
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=31536000, immutable',
      ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}),
    })
    if (how === 'cut') {
      await send(b.subarray(from, from + ((to - from) >> 1)), r, url.host)
      return r.destroy()
    }
    await send(b.subarray(from, to + 1), r, url.host)
    r.end()
  }
  const door = http.createServer((q, r) => {
    r.setMaxListeners(0)
    r.on('error', () => {})
    const url = new URL(q.url)
    if (url.host === new URL(STORE).host) return void store(q, r, url).catch(() => r.destroy())
    if (url.host === site && /^\/(artworks|models|videos)\//.test(url.pathname)) asked.site.push(url.pathname + url.search)
    const u = http.request({ host: url.hostname, port: url.port || 80, path: url.pathname + url.search, method: q.method, headers: q.headers }, async (a) => {
      r.writeHead(a.statusCode, a.headers)
      try {
        for await (const b of a) await send(b, r, url.host)
        r.end()
      } catch {
        r.destroy()
      }
    })
    u.on('error', () => r.destroy())
    r.on('close', () => u.destroy())
    q.pipe(u)
  })
  door.on('connect', (q, c, head) => {
    const [host, p] = q.url.split(':')
    const u = net.connect(+p, host, () => {
      c.write('HTTP/1.1 200 OK\r\n\r\n')
      if (head.length) u.write(head)
      c.pipe(u)
    })
    c.setMaxListeners(0)
    c.on('error', () => u.destroy())
    c.on('close', () => u.destroy())
    u.on('error', () => c.destroy())
    ;(async () => {
      for await (const b of u) await send(b, c, host)
      c.end()
    })().catch(() => c.destroy())
  })
  const sockets = new Set()
  door.on('connection', (c) => {
    sockets.add(c)
    c.on('close', () => sockets.delete(c))
  })
  await new Promise((ok) => door.listen(port, '127.0.0.1', ok))
  return {
    args: [`--proxy-server=http://127.0.0.1:${port}`, '--proxy-bypass-list=<-loopback>', '--disable-quic'],
    took,
    asked,
    /** From now on so many megabits a second. */
    change: whole.change,
    close: () => {
      door.close()
      for (const c of sockets) c.destroy()
    },
  }
}
