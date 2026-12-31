/** A canvas to paint on: the page's own, or in a worker one that belongs to no page. */
export function newCanvas(w: number, h: number): HTMLCanvasElement {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
