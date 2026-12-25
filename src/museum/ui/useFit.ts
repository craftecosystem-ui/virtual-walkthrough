import { useLayoutEffect, type RefObject } from 'react'

/** The steps of `data-tight` in entry.css: closer, closer still, and without the line on how to move. */
const TIGHT = ['', '1', '2', '3']

/**
 * The loading screen never scrolls. Its stylesheet drops what matters least as the window gets shorter. Where a text is still too tall, in any
 * language and at any text size, the gaps between its blocks close step by step; only what fits in none of them is drawn smaller, until it
 * stands between the box's paddings.
 */
export function useFit(box: RefObject<HTMLElement | null>, inner: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const b = box.current, i = inner.current
    if (!b || !i) return
    const fit = () => {
      const s = getComputedStyle(b), room = b.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)
      if (room <= 0) return
      const tall = () => i.getBoundingClientRect().height
      i.style.zoom = ''
      for (const step of TIGHT) {
        if (step) b.dataset.tight = step
        else delete b.dataset.tight
        if (tall() <= room + 0.5) break
      }
      let k = 1
      // lines break anew at each size, so it is measured again after every step
      for (let n = 0; n < 8; n++) {
        const h = tall()
        if (h <= room + 0.5) break
        k = Math.max(0.3, k * Math.min(0.98, room / h))
        i.style.zoom = String(k)
      }
      b.scrollTop = 0
    }
    const o = new ResizeObserver(fit)
    o.observe(b)
    o.observe(i)
    fit()
    return () => o.disconnect()
  }, [box, inner])
}
