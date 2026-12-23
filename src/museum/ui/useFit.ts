import { useLayoutEffect, type RefObject } from 'react'

/**
 * The loading screen never scrolls. Its stylesheet drops what matters least as the window gets shorter; whatever is still too tall, in any
 * language and at any text size, is drawn smaller until it fits between the box's paddings.
 */
export function useFit(box: RefObject<HTMLElement | null>, inner: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const b = box.current, i = inner.current
    if (!b || !i) return
    const fit = () => {
      const s = getComputedStyle(b), room = b.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)
      if (room <= 0) return
      let k = 1
      i.style.zoom = ''
      // lines break anew at each size, so it is measured again after every step
      for (let n = 0; n < 8; n++) {
        const h = i.getBoundingClientRect().height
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
