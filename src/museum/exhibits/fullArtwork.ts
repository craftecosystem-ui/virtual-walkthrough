/**
 * The full picture for the cloths near the visitor.
 *
 * On the wall a bundled artwork hangs as a reduced copy (1024 or 2048 px on its long edge, see artworkTexture.ts), which is as
 * fine as the screen from across the room but not with one's nose to the weave. From Medium up the
 * original file replaces it before the visitor is close enough to tell, and is let go again well away
 * from it, so memory holds a handful of originals and not all of them. Decoding happens off the main
 * thread. Low, and visitors who ask to save data, keep the copy.
 */
import * as THREE from 'three'
import { useMuseum } from '../state/store'
import { visitor } from '../state/visitor'
import { reducedCopy } from './artworkTexture'

/** Loaded within this many metres; from here the reduced copy is still finer than the screen … */
const NEAR = 5
/** … and kept until this far away. */
const FAR = 9
const MAX_HELD = 8

interface Hung {
  url: string
  x: number
  z: number
  anisotropy: number
  show: (full: THREE.Texture | null) => void
  full: THREE.Texture | null
  failed: boolean
}

const hung = new Set<Hung>()
let loading = false

const savesData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

/** Watch a hung artwork: `show` gets its original when the visitor comes near and null when it goes. */
export function hangArtwork(url: string, x: number, z: number, anisotropy: number, show: Hung['show']) {
  if (!reducedCopy(url)) return () => {}
  const h: Hung = { url, x, z, anisotropy, show, full: null, failed: false }
  hung.add(h)
  return () => {
    hung.delete(h)
    release(h)
  }
}

function release(h: Hung) {
  if (!h.full) return
  const t = h.full
  h.full = null
  h.show(null)
  // The copy is back on the wall with React's next render: only then may the original go.
  setTimeout(() => {
    t.dispose()
    ;(t.image as ImageBitmap).close()
  }, 1000)
}

async function fetchFull(h: Hung, gl: THREE.WebGLRenderer) {
  const res = await fetch(h.url)
  if (!res.ok) throw new Error(`${res.status} ${h.url}`)
  // flipped and undithered here, because an ImageBitmap ignores the upload flags
  const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const t = new THREE.Texture(bmp)
  t.flipY = false
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = h.anisotropy
  t.needsUpdate = true
  if (!hung.has(h)) {
    bmp.close()
    return
  }
  gl.initTexture(t) // upload now, not in the middle of the frame that first shows it
  h.full = t
  h.show(t)
}

const away = (h: Hung) => Math.hypot(h.x - visitor.x, h.z - visitor.z)

/** A few times a second: let go of what is far, fetch the nearest one that is missing (one at a time). */
export function tendArtworks(gl: THREE.WebGLRenderer) {
  const st = useMuseum.getState()
  if (st.phase !== 'entered' || st.tier === 'low' || savesData()) return
  const byDistance = [...hung].map((h) => [away(h), h] as const).sort((a, b) => a[0] - b[0])
  byDistance.forEach(([d, h], i) => {
    if (h.full && (d > FAR || i >= MAX_HELD)) release(h)
  })
  if (loading) return
  const next = byDistance.slice(0, MAX_HELD).find(([d, h]) => d < NEAR && !h.full && !h.failed)?.[1]
  if (!next) return
  loading = true
  fetchFull(next, gl)
    .catch(() => {
      next.failed = true // the copy stays on the wall
    })
    .finally(() => {
      loading = false
    })
}
