/**
 * Click the floor to walk there, anywhere in the building.
 *
 * One invisible sheet just above the floors of every room takes the pointer (walls, tables and works in
 * front of it still come first: see the nearest-hit filter in VisitorController). A ring lies under the
 * mouse; a click leaves the ring where one is going and sends two ripples out from it.
 */
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { MUSEUM } from '../config/museum'
import { pointAt } from '../ui/pointers'
import { useMuseum } from '../state/store'
import { visitor } from '../state/visitor'
import { buzz } from '../utils/buzz'
import { walkTo } from './focus'
import { wasDrag } from './tap'
import { setting } from '../sutradhar/settings'

const S = MUSEUM.wings.shell
const RIPPLE_S = 1.1
const RING_Y = 0.004
const unseen = new THREE.MeshBasicMaterial({ visible: false })
const noRaycast = () => null

type Ring = THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>

const show = (r: Ring, opacity: number) => {
  r.material.opacity = opacity
  r.visible = opacity > 0.01
}

function FloorRing({ ref, inner = 0.2, outer = 0.235 }: { ref: React.RefObject<Ring | null>; inner?: number; outer?: number }) {
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, RING_Y, 0]} visible={false} raycast={noRaycast} renderOrder={2}>
      <ringGeometry args={[inner, outer, 64]} />
      <meshBasicMaterial color="#fffaf0" transparent opacity={0} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

export function WalkFloor() {
  const hover = useRef<Ring>(null)
  const goal = useRef<Ring>(null)
  const waveA = useRef<Ring>(null)
  const waveB = useRef<Ring>(null)
  const over = useRef(false)
  /** The walk the goal ring belongs to, and seconds since its click. */
  const mark = useRef({ x: 0, z: 0, t: Infinity })

  useFrame((_, dt) => {
    const soft = (r: Ring, to: number, speed: number) => show(r, r.material.opacity + (to - r.material.opacity) * (1 - Math.exp(-speed * dt)))
    if (hover.current) soft(hover.current, over.current ? 0.55 : 0, 13)
    const m = mark.current
    m.t += dt
    const w = visitor.walkTarget
    if (goal.current) soft(goal.current, w && w.x === m.x && w.z === m.z ? 0.7 : 0, 9)
    const k = m.t / RIPPLE_S
    const waves: [Ring | null, number, number][] = [
      [waveA.current, k, 0.9],
      [waveB.current, k * 1.35 - 0.35, 0.65],
    ]
    for (const [r, q, strength] of waves) {
      if (!r) continue
      const on = q > 0 && q < 1
      if (on) r.scale.setScalar(1 + (1 - (1 - q) ** 2) * (r === waveA.current ? 3.4 : 2.1))
      show(r, on ? strength * (1 - q) ** 2 : 0)
    }
  })

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    over.current = setting('walking', 'click') && e.pointerType === 'mouse'
    if (over.current) pointAt('walk')
    hover.current?.position.set(e.point.x, RING_Y, e.point.z)
  }
  const onOut = () => {
    over.current = false
    pointAt(null)
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const st = useMuseum.getState()
    if (!setting('walking', 'click') || wasDrag(e) || st.phase !== 'entered') return
    const p = walkTo(e.point.x, e.point.z)
    buzz('floor')
    mark.current = { x: p.x, z: p.z, t: st.reducedMotion || !setting('walking', 'ripple') ? Infinity : 0 }
    for (const r of [goal.current, waveA.current, waveB.current]) r?.position.set(p.x, RING_Y, p.z)
  }

  return (
    <group>
      <mesh
        name="walk-floor"
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(S.minX + S.maxX) / 2, 0.001, (S.minZ + S.maxZ) / 2]}
        material={unseen}
        onPointerMove={onMove}
        onPointerOut={onOut}
        onClick={onClick}
      >
        <planeGeometry args={[S.maxX - S.minX, S.maxZ - S.minZ]} />
      </mesh>
      <FloorRing ref={hover} />
      <FloorRing ref={goal} />
      <FloorRing ref={waveA} inner={0.215} outer={0.235} />
      <FloorRing ref={waveB} inner={0.22} outer={0.235} />
    </group>
  )
}
