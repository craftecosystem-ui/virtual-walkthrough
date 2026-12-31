/**
 * A worker's own code may come in several files, and what it is told before its last one has run is lost without a word. So it says when it
 * listens (`listens()` at the end of its file), and nothing is told to it before. The answer is false if it has not said so in half a minute.
 */
const READY = 'ready'
export const listens = () => self.postMessage(READY)

export function whenReady(worker: Worker, patience = 30000): Promise<boolean> {
  return new Promise((say) => {
    const late = setTimeout(() => say(false), patience)
    const hear = (e: MessageEvent) => {
      if (e.data !== READY) return
      clearTimeout(late)
      worker.removeEventListener('message', hear)
      say(true)
    }
    worker.addEventListener('message', hear)
  })
}
