import type { InteractiveItem } from './registry'

export interface Eye {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
}

const REACH = 3.4
const TOO_NEAR = 0.2
const FACING = 0.55
const DISPLAY_SIDE = 0.25
const CENTRE = 0.15
const PER_METRE = 0.03
const KEEP = 0.04

const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))

export function chooseWork(
  works: Iterable<InteractiveItem>,
  eye: Eye,
  current: { kind: string; id: string } | null,
  hidden: (work: InteractiveItem) => boolean,
): InteractiveItem | null {
  const sinY = Math.sin(eye.yaw)
  const cosY = Math.cos(eye.yaw)
  const flat = Math.cos(eye.pitch)
  const vx = -sinY * flat
  const vy = Math.sin(eye.pitch)
  const vz = -cosY * flat
  const off = (x: number, y: number, z: number) => Math.acos(clamp((x * vx + y * vy + z * vz) / (Math.hypot(x, y, z) || 1), 1))
  let best: InteractiveItem | null = null
  let least = Infinity
  for (const it of works) {
    const dx = it.center[0] - eye.x
    const dy = it.center[1] - eye.y
    const dz = it.center[2] - eye.z
    const dist = Math.hypot(dx, dz)
    if (dist > REACH || dist < TOO_NEAR) continue
    const nx = it.normal[0]
    const nz = it.normal[2]
    if (-(dx * nx + dz * nz) < DISPLAY_SIDE) continue
    if ((-dx * sinY - dz * cosY) / dist < FACING) continue
    const centre = off(dx, dy, dz)
    let edge = centre
    const towards = vx * nx + vz * nz
    if (towards < -1e-3) {
      const t = (dx * nx + dz * nz) / towards
      const side = clamp((vx * t - dx) * nz - (vz * t - dz) * nx, it.size[0] / 2)
      const up = clamp(vy * t - dy, it.size[1] / 2)
      edge = Math.min(centre, off(dx + side * nz, dy + up, dz - side * nx))
    }
    let score = edge + CENTRE * centre + PER_METRE * dist
    if (current && it.id === current.id && it.kind === current.kind) score -= KEEP
    if (score >= least || hidden(it)) continue
    least = score
    best = it
  }
  return best
}
