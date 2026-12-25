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
    const tall = () => i.getBoundingClientRect().height
    let fitted = NaN
    let given = NaN
    const space = () => {
      const s = getComputedStyle(b)
      return b.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)
    }
    const fit = () => {
      const room = space()
      if (room <= 0 || (Math.abs(room - given) < 0.5 && Math.abs(tall() - fitted) < 0.5)) return
      b.dataset.fitting = ''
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
      fitted = tall()
      given = room
      delete b.dataset.fitting
      b.scrollTop = 0
    }
    const o = new ResizeObserver(fit)
    o.observe(b)
    o.observe(i)
    fit()
    return () => o.disconnect()
  }, [box, inner])
}
