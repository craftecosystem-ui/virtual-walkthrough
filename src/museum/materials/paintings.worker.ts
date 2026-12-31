/** Paints away from the page (painters.ts). In: an Order. Out: { id, painted }, null if it cannot be done here. */
import { listens } from '../utils/workerReady'
import { paintNow, type Order, type Painted } from './painters'

self.onmessage = (e: MessageEvent<Order>) => {
  const { id, blurs } = e.data
  let painted: Painted | null = null
  try {
    const pen = new OffscreenCanvas(1, 1).getContext('2d')
    if (pen && 'filter' in pen === blurs) {
      const { pictures, bytes } = paintNow(e.data)
      painted = { pictures: pictures.map((c) => (c as unknown as OffscreenCanvas).transferToImageBitmap()), bytes }
    }
  } catch {
    // the page does it
  }
  self.postMessage({ id, painted }, { transfer: painted ? [...(painted.pictures as ImageBitmap[]), ...(painted.bytes ? [painted.bytes.buffer] : [])] : [] })
}
listens('paintings')
