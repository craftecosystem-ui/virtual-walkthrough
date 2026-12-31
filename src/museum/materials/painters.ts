/** Everything the worker (paintings.worker.ts) can paint, and the page in its place. */
import { paintBlocks, paintBook, paintCarving, paintCloth, paintDemo, paintGround, paintPrints, paintSheet, paintSwatch } from '../models/clothPainting'
import { DECOR_PAINTERS, type DecorTextureKind } from './decorPainting'

/** What was painted: canvases from the page, bitmaps from the worker. */
export interface Painted {
  pictures: CanvasImageSource[]
  bytes?: Uint8Array<ArrayBuffer>
}
export interface OnCanvas extends Painted {
  pictures: HTMLCanvasElement[]
}

const only = <A extends unknown[]>(paint: (...args: A) => HTMLCanvasElement[]) => (...args: A): OnCanvas => ({ pictures: paint(...args) })

export const PAINTERS = {
  cloth: only(paintCloth),
  blocks: only(paintBlocks),
  carving: only(paintCarving),
  sheet: only(paintSheet),
  swatch: only(paintSwatch),
  demo: only(paintDemo),
  ground: only(paintGround),
  prints: only(paintPrints),
  book: only(paintBook),
  /** The colours, then the mask in all its sizes; bytes: the relief. */
  decor: (kind: DecorTextureKind, width: number): OnCanvas => {
    const { map, alpha = [], normal } = DECOR_PAINTERS[kind](width)
    return { pictures: [map, ...alpha], bytes: normal }
  },
}
export type Painter = keyof typeof PAINTERS

export interface Order {
  id: number
  what: Painter
  args: unknown[]
  /** Whether the page's canvases can blur: the worker has to paint the same picture. */
  blurs: boolean
}
export const paintNow = ({ what, args }: Pick<Order, 'what' | 'args'>) => (PAINTERS[what] as (...args: unknown[]) => OnCanvas)(...args)
