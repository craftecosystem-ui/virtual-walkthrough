/**
 * A worker's own code may come in several files, and what it is told before its last one has run is lost without a word. So it says when it
 * listens, and as whom (`listens(name)` at the end of its file), and nothing is told to it before. The answer is false if it has not said so in
 * half a minute, or is another one than was asked for (ownWorkers.ts).
 */
const READY = 'ready: '
export const listens = (name: string) => self.postMessage(READY + name)

export function whenReady(worker: Worker, name: string, patience = 30000): Promise<boolean> {
  return new Promise((say) => {
    const late = setTimeout(() => say(false), patience)
    const hear = (e: MessageEvent) => {
      if (typeof e.data !== 'string' || !e.data.startsWith(READY)) return
      clearTimeout(late)
      worker.removeEventListener('message', hear)
      say(e.data === READY + name)
    }
    worker.addEventListener('message', hear)
  })
}
