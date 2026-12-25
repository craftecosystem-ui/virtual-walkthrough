/**
 * Rooms the curators have closed (sutradhar/rooms.ts): a rope across each doorway, which also stops the visitor and every
 * way that is looked for, and a line that says so to who stands before it. Nothing is here while no room is closed. Nobody
 * is shut in: a room closes when the visitor is out of it.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { create } from 'zustand'
import { DOORS, type Door } from '../config/doors'
import { zoneAt } from '../config/layout'
import { useLang, useT } from '../i18n'
import { zoneName } from '../i18n/content'
import { setGates } from '../navigation/collision'
import { visitor } from '../state/visitor'
import { setting } from '../sutradhar/settings'

const useGate = create<{ room: string | null }>(() => ({ room: null }))
const NEAR_M = 1.8

export function ClosedRooms() {
  const [doors, setDoors] = useState<Door[]>([])
  const shut = useRef('')
  const t = useRef(1)
  useFrame((_, dt) => {
    t.current += dt
    if (t.current < 0.25) return
    t.current = 0
    const closed = setting('rooms', 'closed')
    if (!closed.length && !shut.current) return
    const inside = zoneAt(visitor.x, visitor.z)?.id
    const now = closed.filter((r) => r !== inside || shut.current.split(',').includes(r))
    if (now.join() !== shut.current) {
      shut.current = now.join()
      const next = DOORS.filter((d) => d.rooms.some((r) => now.includes(r)))
      setGates(next)
      setDoors(next)
    }
    const at = doors.find((d) => Math.hypot(d.x - visitor.x, d.z - visitor.z) < NEAR_M + d.half)
    const room = at?.rooms.find((r) => now.includes(r)) ?? null
    if (room !== useGate.getState().room) useGate.setState({ room })
  })
  useEffect(() => () => { setGates([]); useGate.setState({ room: null }) }, [])
  return doors.length ? <Ropes doors={doors} /> : null
}

function Ropes({ doors }: { doors: Door[] }) {
  const made = useMemo(() => ({
    post: new THREE.CylinderGeometry(0.022, 0.022, 0.96, 16).translate(0, 0.48, 0),
    foot: new THREE.CylinderGeometry(0.15, 0.16, 0.025, 28).translate(0, 0.0125, 0),
    knob: new THREE.SphereGeometry(0.036, 20, 14).translate(0, 0.98, 0),
    brass: new THREE.MeshStandardMaterial({ color: '#b08d57', roughness: 0.34, metalness: 0.9 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#6b1f22', roughness: 0.95 }),
  }), [])
  useEffect(() => () => Object.values(made).forEach((x) => x.dispose()), [made])
  return (
    <group name="closed-rooms">
      {doors.map((d) => (
        <group key={`${d.x},${d.z}`} position={[d.x, 0, d.z]} rotation={[0, Math.atan2(-d.uz, d.ux), 0]}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (d.half - 0.2), 0, 0]}>
              <mesh geometry={made.post} material={made.brass} castShadow raycast={() => null} />
              <mesh geometry={made.foot} material={made.brass} receiveShadow raycast={() => null} />
              <mesh geometry={made.knob} material={made.brass} raycast={() => null} />
            </group>
          ))}
          <Rope half={d.half - 0.2} material={made.cloth} />
        </group>
      ))}
    </group>
  )
}
function Rope({ half, material }: { half: number; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const p = Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1; return new THREE.Vector3(u * half, 0.88 - 0.16 * (1 - u * u), 0) })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.017, 10)
  }, [half])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material} castShadow raycast={() => null} />
}

/** For who stands before the rope. */
export function ClosedNotice() {
  const room = useGate((s) => s.room)
  const t = useT()
  const lang = useLang()
  if (!room) return null
  return (
    <div className="ui-prompt ui-panel is-visible" role="status">
      <span className="ui-prompt__title">{t('rooms.closed', { room: zoneName(room, lang) })}</span>
    </div>
  )
}
