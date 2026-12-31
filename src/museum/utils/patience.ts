/**
 * How long the opening screen waits. Nothing is shown unfinished: while anything still comes or is being made ready, however slowly, the
 * door stays shut; only when nothing at all has moved for a while is it opened without the rest. Counted in the page's own beats: while the
 * page stood still nothing could move.
 */
export class Patience {
  private limit: number
  private quiet = 0
  private moved = -1
  constructor(limit: number) {
    this.limit = limit
  }
  /** Asked again and again: is the wait over? `moved` grows with each thing that came or was done; `ms`: since the last question. */
  over(ready: boolean, moved: number, ms: number): boolean {
    if (moved !== this.moved) this.quiet = 0
    else this.quiet += Math.min(ms, 1000)
    this.moved = moved
    return ready || this.quiet >= this.limit
  }
}
