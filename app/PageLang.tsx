'use client'
/** Says on <html> which language a page is in and which way it runs: the layout, which writes <html>, does not see the address. */
import { useEffect } from 'react'
import { saying } from '@/museum/i18n/saying'

export function PageLang({ tag, dir }: { tag: string; dir: 'ltr' | 'rtl' }) {
  useEffect(() => {
    const h = document.documentElement
    h.lang = tag
    h.dir = dir
    return () => {
      h.lang = 'en'
      h.removeAttribute('dir')
    }
  }, [tag, dir])
  return <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: saying(tag, dir) }} />
}
