'use client'

/**
 * Registers /sw.js (public/sw.js) in production builds only, and says when the page that is open has become older than the site
 * (version.ts): on a long visit, across a release. A small toast then offers "Reload", which answers at once and loads the page again.
 *
 * A new worker alone is no reason for a word or for loading again: it waits, and comes in by itself at the visit after the last tab
 * was closed. It is never told to take over, for that waits for every file the old one is still fetching. Files fetched before stay in
 * the store as long as VERSION in sw.js is the same. In development any previously installed worker is unregistered so stale caches
 * never mask code changes.
 */
import { lazy, Suspense, useEffect, useState } from 'react'
import { pageIsOld } from './version'

const UpdateToast = lazy(() => import('./UpdateToast'))
const HOUR = 60 * 60 * 1000

export function ServiceWorkerRegistration() {
  const [old, setOld] = useState(false)

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      if ('serviceWorker' in navigator) void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.active?.scriptURL.endsWith('/sw.js') && void r.unregister()))
      return
    }
    const register = () => { navigator.serviceWorker?.register('/sw.js', { scope: '/' }).catch(() => { /* unsupported / blocked — the site works without it */ }) }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
    // once an hour, and when somebody comes back to a tab after longer than that (a tablet that slept); once it was said, no more
    const page = location.href; let looked = Date.now(), said = false
    const look = async () => {
      if (said || document.hidden || Date.now() - looked < HOUR) return
      looked = Date.now()
      if (await pageIsOld(page)) { said = true; setOld(true) }
    }
    const timer = window.setInterval(() => void look(), 60 * 1000), back = () => void look()
    document.addEventListener('visibilitychange', back)
    return () => {
      said = true
      window.clearInterval(timer)
      window.removeEventListener('load', register)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])

  if (!old) return null
  return <Suspense fallback={null}><UpdateToast onNow={() => window.location.reload()} onLater={() => setOld(false)} /></Suspense>
}
