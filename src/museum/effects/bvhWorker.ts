/**
 * The BVH worker handed to the path tracer: three-mesh-bvh's GenerateMeshBVHWorker running our own
 * worker script (bvh.worker.ts), which loads under Turbopack where the library's does not.
 */
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js'

class MuseumBVHWorker extends GenerateMeshBVHWorker {
  // Called by the library's WorkerBase constructor; same message protocol as the library's worker.
  getWorker() {
    return new Worker(new URL('./bvh.worker.ts', import.meta.url), { type: 'module' })
  }
}

export function createBVHWorker(): GenerateMeshBVHWorker {
  return new MuseumBVHWorker()
}
