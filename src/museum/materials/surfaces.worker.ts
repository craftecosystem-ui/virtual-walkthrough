/** Paints the procedural surfaces away from the page. In: { key, kind, size }. Out: { key, bytes }, or null if it could not be done. */
import { listens } from '../utils/workerReady'
import { paintSurface, type SurfaceBytes, type TextureKind } from './surfaceFields'

self.onmessage = (e: MessageEvent<{ key: string; kind: TextureKind; size: number }>) => {
  const { key, kind, size } = e.data
  let bytes: SurfaceBytes | null = null
  try {
    bytes = paintSurface(kind, size)
  } catch {
    // the page does it
  }
  self.postMessage({ key, bytes }, { transfer: bytes ? [bytes.map.buffer, bytes.roughness.buffer, bytes.normal.buffer] : [] })
}
listens('surfaces')
