import { useEffect, useState, type ComponentProps } from 'react'
import { fromStore, store } from '../utils/store'

/** A picture of a work in the page itself: the one that hangs on the wall came from the museum's store, so it is not asked for a second time at the site. */
export function LargePicture({ src, alt, ...rest }: ComponentProps<'img'> & { src: string }) {
  const [at, setAt] = useState(() => (store.of(src) ? undefined : src))
  useEffect(() => {
    if (at) return
    let own: string | undefined
    let gone = false
    void fromStore(src).then((file) => {
      if (gone) return
      own = file ? URL.createObjectURL(file) : undefined
      setAt(own ?? src)
    })
    return () => {
      gone = true
      if (own) setTimeout(URL.revokeObjectURL, 1000, own)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each picture (its key)
  }, [src])
  return <img {...rest} src={at} alt={alt} />
}
