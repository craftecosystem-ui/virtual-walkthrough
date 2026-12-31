/**
 * The rooms are set up one piece after another, in the order they stand in the scene, with the page's own work in between: all at once the
 * page stood still for seconds. A list (effects/InTurn.tsx) joins with the number of its pieces and is told how many of them may stand. A list
 * within a piece comes before the rest of the list that piece is in, so the order is the one in which everything was set up at once.
 */
export interface List {
  total: number
  /** Its pieces are alike and light: after a quick one several may come at once. Else one at a time, for nobody knows what the next one takes. */
  light?: boolean
  /** So many of its pieces may stand now. */
  show(n: number): void
  /** So many it was told last. It keeps them when it is taken away and joins again, as React does where a piece waits for a file anew. */
  shown?: number
}

/** So long the page may be busy with several pieces at once, in milliseconds. */
const STRETCH = 40

export class Turns {
  /** The lists that are not whole yet, the one whose turn it is first. */
  private waiting: { list: List }[] = []
  /** Joined since the last piece was asked for. */
  private joined: { list: List }[] = []
  private many = 1
  private asked: number | null = null
  private next: ReturnType<typeof setTimeout> | null = null
  private begun = false
  private now: () => number
  constructor(now: () => number = () => performance.now()) {
    this.now = now
  }

  /** Every piece of every list stands. */
  get done() {
    return this.begun && !this.waiting.length && !this.joined.length
  }

  /** The answer takes the list away again. */
  join(list: List): () => void {
    const entry = { list }
    this.begun = true
    this.joined.push(entry)
    // nothing under way that would say when it stands
    if (this.asked === null) this.go()
    return () => {
      const first = this.waiting[0] === entry
      this.waiting = this.waiting.filter((e) => e !== entry)
      this.joined = this.joined.filter((e) => e !== entry)
      // it will not say any more that its piece stands
      if (first && this.asked !== null) {
        this.asked = null
        this.go()
      }
    }
  }

  /** The pieces last asked for stand. */
  stands(list: List) {
    if (this.asked === null || this.waiting[0]?.list !== list) return
    const took = this.now() - this.asked
    this.asked = null
    this.many = took < STRETCH / 4 ? Math.min(8, this.many * 2) : 1
    this.go()
  }

  private go() {
    this.next ??= setTimeout(() => {
      this.next = null
      this.waiting.unshift(...this.joined.splice(0))
      while (this.waiting.length && (this.waiting[0].list.shown ?? 0) >= this.waiting[0].list.total) this.waiting.shift()
      const first = this.waiting[0]?.list
      if (!first || this.asked !== null) return
      first.shown = Math.min(first.total, (first.shown ?? 0) + (first.light ? this.many : 1))
      this.asked = this.now()
      first.show(first.shown)
    })
  }
}
