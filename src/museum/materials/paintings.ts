/**
 * The pictures the museum paints itself (cloth, blocks, wall decor) come from a worker: the page would stand still for seconds, most of
 * it waiting for the graphics card to give back what was painted, for the grain is laid over it pixel by pixel. The textures are
 * there at once but without a version, so three.js asks for nothing of them until they are painted. Where a worker cannot paint, the page
 * does, one picture after another.
 */
import type * as THREE from 'three'
import '../utils/ownWorkers'
import { whenReady } from '../utils/workerReady'
import { paintNow, type Order, type Painted, type Painter, type PAINTERS } from './painters'

let worker: Worker | null | undefined
let ready: Promise<boolean>
let orders = 0
const waiting = new Map<number, (painted: Painted | null) => void>()
const painting = new Set<Promise<void>>()

/** The worker cannot be had: what it was asked for, the page paints. */
function without() {
  worker?.terminate()
  worker = null
  for (const say of [...waiting.values()]) say(null)
}

function hand(): Worker | null {
  if (worker !== undefined) return worker
  worker = null
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null
  try {
    worker = new Worker(new URL('./paintings.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; painted: Painted | null }>) => waiting.get(e.data.id)?.(e.data.painted)
    ready = whenReady(worker, 'paintings')
    void ready.then((yes) => yes || without())
    worker.onerror = without
    worker.onmessageerror = without
  } catch {
    // the page does it
  }
  return worker
}

let blurs: boolean | undefined
const pageBlurs = () => (blurs ??= 'filter' in (document.createElement('canvas').getContext('2d') ?? {}))

/** Has it painted; `place` gets the pictures. The answer comes when that is done, or could not be. */
export function painted<K extends Painter>(what: K, args: Parameters<(typeof PAINTERS)[K]>, place: (painted: Painted) => void): Promise<void> {
  const by = hand()
  const order: Order = { id: ++orders, what, args, blurs: !!by && pageBlurs() }
  const done = (async () => {
    let got: Painted | null = null
    if (by) {
      got = await new Promise<Painted | null>((say) => {
        waiting.set(order.id, say)
        void ready.then((yes) => yes && by.postMessage(order))
      })
      waiting.delete(order.id)
    }
    if (!got) {
      await new Promise((go) => setTimeout(go))
      got = paintNow(order)
    }
    place(got)
  })().catch((err) => console.warn(`[museum] "${what}" could not be painted`, err))
  painting.add(done)
  void done.finally(() => painting.delete(done))
  return done
}

/** All pictures asked for so far are painted. */
export async function paintingsDone(): Promise<void> {
  while (painting.size) await Promise.all(painting)
}

/** The picture onto a canvas of the page: an ImageBitmap itself would be hung upside down (WebGL does not turn it). */
export function copyOnto(canvas: HTMLCanvasElement, picture: CanvasImageSource, last = true) {
  const g = canvas.getContext('2d')!
  g.save()
  g.globalCompositeOperation = 'copy'
  g.drawImage(picture, 0, 0)
  g.restore()
  if (last && typeof ImageBitmap !== 'undefined' && picture instanceof ImageBitmap) picture.close()
}

/** These textures, each with a canvas of the right size, get their pictures when they are painted. */
export function paintedOnto<K extends Painter>(what: K, args: Parameters<(typeof PAINTERS)[K]>, textures: THREE.Texture[]) {
  for (const t of textures) t.version = 0
  void painted(what, args, ({ pictures }) =>
    textures.forEach((t, k) => {
      copyOnto(t.image as HTMLCanvasElement, pictures[k])
      t.needsUpdate = true
    }),
  )
}
