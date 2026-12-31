/** The files the loaders are fetching just now, and those that are over (here, or given up), by their address on the site. */
export const underway = {
  now: new Map<string, number>(),
  done: new Set<string>(),
  begin(url: string): () => void {
    const u = url.split('?')[0]
    this.now.set(u, (this.now.get(u) ?? 0) + 1)
    let open = true
    return () => {
      if (!open) return
      open = false
      const left = this.now.get(u)! - 1
      if (left) this.now.set(u, left)
      else this.now.delete(u)
      this.done.add(u)
    }
  },
}
