/** What the worker cannot paint the page paints, and nobody waits for ever (materials/paintings.ts). */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import * as THREE from 'three'

/** A pen that takes everything. */
const pen = () => new Proxy({ filter: '' } as Record<string, unknown>, {
  get: (t, k) => (k in t ? t[k as string] : k === 'getImageData' || k === 'createImageData' ? (...a: number[]) => ({ data: new Uint8ClampedArray(4 * a.at(-1)! * a.at(-2)!) }) : () => ({ addColorStop() {} })),
  set: (t, k, v) => ((t[k as string] = v), true),
})
const canvas = () => {
  const p = pen()
  return { width: 300, height: 150, getContext: () => p }
}
type Answer = (w: { onmessage?: (e: unknown) => void; onerror?: (e: unknown) => void }, order: { id: number }) => void
const world = globalThis as unknown as Record<string, unknown>
let run = 0
async function withWorker(answer: Answer | null) {
  world.document = { createElement: canvas }
  world.OffscreenCanvas = class {}
  world.Worker = answer && class {
    /** Its code comes in several files: what it is told before the last one has run is lost. */
    private listens = false
    addEventListener(_: string, hear: (e: unknown) => void) {
      setTimeout(() => {
        this.listens = true
        hear({ data: 'ready: paintings' })
      }, 5)
    }
    removeEventListener() {}
    postMessage(order: { id: number }) {
      if (this.listens) setTimeout(() => answer(this as never, order))
    }
    terminate() {}
  }
  if (!answer) delete world.Worker
  // a fresh one each time: it remembers its worker
  return (await import(`../../src/museum/materials/paintings?${run++}`)) as typeof import('../../src/museum/materials/paintings')
}
afterEach(() => {
  for (const k of ['document', 'OffscreenCanvas', 'Worker']) delete world[k]
})
const picture = () => new THREE.CanvasTexture(canvas() as unknown as HTMLCanvasElement)

for (const [name, answer] of [
  ['no worker at all', null],
  ['a worker that cannot paint', (w, { id }) => w.onmessage?.({ data: { id, painted: null } })],
  ['a worker that breaks', (w) => w.onerror?.({})],
] as [string, Answer | null][])
  test(`${name}: the page paints`, async () => {
    const { paintedOnto, paintingsDone } = await withWorker(answer)
    const [a, b] = [picture(), picture()]
    paintedOnto('ground', [8, 8, 'a'], [a])
    paintedOnto('ground', [8, 8, 'b'], [b])
    assert.deepEqual([a.version, b.version], [0, 0], 'three.js asks for nothing of them yet')
    await paintingsDone()
    assert.deepEqual([a.version > 0, b.version > 0], [true, true])
  })
test('what the worker painted is taken as it is', async () => {
  const { painted, paintingsDone } = await withWorker((w, { id }) => w.onmessage?.({ data: { id, painted: { pictures: ['its picture'] } } }))
  let got: unknown[] = []
  painted('ground', [8, 8, 'a'], (p) => (got = p.pictures))
  await paintingsDone()
  assert.deepEqual(got, ['its picture'])
})
test('a picture that cannot be painted holds nobody up', async () => {
  const { painted, paintingsDone } = await withWorker(null)
  const say = console.warn
  console.warn = () => {}
  painted('ground', [8, 8, 'a'], () => {
    throw new Error('no')
  })
  await paintingsDone()
  console.warn = say
})
test('a worker that never says that it listens is given up', async () => {
  const { whenReady } = await import('../../src/museum/utils/workerReady')
  const silent = { addEventListener() {}, removeEventListener() {} } as unknown as Worker
  assert.equal(await whenReady(silent, 'paintings', 5), false)
  const other = { addEventListener: (_: string, hear: (e: unknown) => void) => hear({ data: 'ready: surfaces' }), removeEventListener() {} } as unknown as Worker
  assert.equal(await whenReady(other, 'paintings'), false, 'it is another one')
  const { ownAddress } = await import('../../src/museum/utils/ownWorkers')
  assert.notEqual(String(ownAddress('/start.js#params=a')).split('#')[0], String(ownAddress('/start.js#params=b')).split('#')[0])
  assert.equal(ownAddress('/plain.js'), '/plain.js')
})
