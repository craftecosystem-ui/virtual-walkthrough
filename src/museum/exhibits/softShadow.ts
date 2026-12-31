/**
 * The soft shadow that a frame, a cloth on its board and a label lay on the wall. Only the sun has a shadow map: the lamps on the tracks, which
 * light the galleries, throw none, so the works looked stuck to the wall. This one is painted: one mesh for a work with its label, one small
 * picture and one material for all of them, and nothing is drawn behind the work itself.
 */
import * as THREE from 'three'
import { wallInk } from '../materials/wallInk'

export interface Rect { x: number; y: number; w: number; h: number; soft: number; drop: number }

/** A rim round each rectangle, from `soft` outside its edge to `soft` within it, a little lower than what throws it. Millimetres off the wall. */
export function softShadowGeometry(rects: Rect[]): THREE.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = []
  for (const r of rects) {
    const first = at.length / 3
    const s = Math.min(r.soft, r.w / 2, r.h / 2)
    const xs = [-r.w / 2 - s, -r.w / 2 + s, r.w / 2 - s, r.w / 2 + s], ys = [-r.h / 2 - s, -r.h / 2 + s, r.h / 2 - s, r.h / 2 + s]
    const deep = [0, 1, 1, 0]
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      at.push(r.x + xs[i], r.y - r.drop + ys[j], 0)
      uv.push(deep[i], deep[j])
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      if (i === 1 && j === 1) continue
      const a = first + j * 4 + i
      index.push(a, a + 1, a + 5, a, a + 5, a + 4)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

let made: THREE.MeshBasicMaterial | null = null
export function softShadowMaterial(): THREE.MeshBasicMaterial {
  if (made) return made
  const N = 32
  const data = new Uint8Array(N * N * 4)
  const rise = (t: number) => t * t * (3 - 2 * t)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4
    data[k] = data[k + 1] = data[k + 2] = 255
    data[k + 3] = Math.round(255 * rise(i / (N - 1)) * rise(j / (N - 1)))
  }
  const map = new THREE.DataTexture(data, N, N)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  made = new THREE.MeshBasicMaterial({ ...wallInk, color: '#1a120b', map, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
  return made
}
