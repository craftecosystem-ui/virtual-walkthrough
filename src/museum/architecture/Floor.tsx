/**
 * Soft light-oak floor (gallery + reception). On Ultra the oak receives real-time blurred
 * planar reflections. Click-to-walk is navigation/WalkFloor.tsx.
 */
import { MeshReflectorMaterial } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { KEY, MUSEUM } from '../config/museum'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { createMeterBoxGeometry } from '../materials/geometry'
import { useMaterials } from '../materials/materials'
import { useMuseum } from '../state/store'

const T = MUSEUM.walls.exteriorThickness
const FLOOR_T = 0.1

export function Floor() {
  const m = useMaterials()
  const tier = useMuseum((s) => s.tier)
  const reflect = withDevOverrides(QUALITY_PRESETS[tier]).floorReflections

  const gallery = useMemo(() => {
    const w = KEY.gx * 2 + T * 2
    const l = -KEY.gzNorth + T + KEY.rzNorth
    return { geo: createMeterBoxGeometry(w, FLOOR_T, l), pos: [0, -FLOOR_T / 2, (KEY.gzNorth - T + KEY.rzNorth) / 2] as [number, number, number] }
  }, [])
  const reception = useMemo(() => {
    const w = KEY.rx * 2 + T * 2
    const l = KEY.rzSouth + T - KEY.rzNorth
    return { geo: createMeterBoxGeometry(w, FLOOR_T, l), pos: [0, -FLOOR_T / 2, (KEY.rzSouth + T + KEY.rzNorth) / 2] as [number, number, number] }
  }, [])

  const oak = m.oakFloor as THREE.MeshStandardMaterial

  return (
    <group>
      {[gallery, reception].map((f, i) => (
        <mesh key={i} geometry={f.geo} position={f.pos} receiveShadow material={reflect ? undefined : oak}>
          {reflect && (
            <MeshReflectorMaterial
              map={oak.map}
              normalMap={oak.normalMap}
              normalScale={new THREE.Vector2(0.3, 0.3)}
              roughnessMap={oak.roughnessMap}
              roughness={0.55}
              color={oak.color}
              metalness={0}
              blur={[400, 120]}
              resolution={1024}
              mixBlur={1.2}
              mixStrength={0.9}
              mixContrast={1}
              depthScale={0.6}
              minDepthThreshold={0.3}
              maxDepthThreshold={1.3}
              mirror={0.35}
              envMapIntensity={0.6}
            />
          )}
        </mesh>
      ))}
    </group>
  )
}

/** Exterior paving glimpsed through the entrance doors. */
export function ExteriorGround() {
  const m = useMaterials()
  const geo = useMemo(() => createMeterBoxGeometry(200, 0.02, 200), [])
  return <mesh geometry={geo} material={m.stone} position={[0, -0.035, 0]} receiveShadow raycast={() => null} />

}
