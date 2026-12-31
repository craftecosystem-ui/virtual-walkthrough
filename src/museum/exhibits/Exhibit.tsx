/**
 * Hand-block display table placed beside its artwork:
 *   carved block (tool)  →  impression swatch (process)  →  artwork on the wall (finished textile)
 * Clicking the block opens the 3D inspection viewer; clicking the table opens its information.
 */
import type { ThreeEvent } from '@react-three/fiber'
import { Suspense, useEffect, useMemo } from 'react'
import { DISPLAY_TABLE, type ExhibitConfig } from '../config/exhibits'
import { LIGHTING } from '../config/lighting'
import type { Vec3 } from '../config/museum'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { registerItem } from '../interaction/registry'
import { TrackSpot } from '../lighting/TrackLight'
import { mountFor } from '../lighting/tracks'
import { createMeterBoxGeometry } from '../materials/geometry'
import { useMaterials } from '../materials/materials'
import { loc, translate, useLang } from '../i18n'
import { createLabelTexture } from '../materials/wallGraphics'
import { focusOn } from '../navigation/focus'
import { pointAt } from '../ui/pointers'
import { useMuseum } from '../state/store'
import { setting } from '../sutradhar/settings'
import { workOf } from '../sutradhar/works'
import { ErrorBoundary } from '../utils/ErrorBoundary'
import { useAsyncTexture } from '../utils/useAsyncTexture'
import { Artifact3D } from './Artifact3D'
import { ImpressionSwatch } from './ImpressionSwatch'
import { tablePlacement } from './placement'
import { softShadowGeometry, softShadowMaterial } from './softShadow'
import { wasDrag } from '../navigation/tap'

const T = DISPLAY_TABLE
const LEAN = 0.35

function DisplayTable() {
  const m = useMaterials()
  const top = useMemo(() => createMeterBoxGeometry(T.length, 0.04, T.depth, { grainAxis: 'x' }), [])
  const base = useMemo(() => createMeterBoxGeometry(T.length - 0.14, T.height - 0.06, T.depth - 0.14), [])
  // half a centimetre back: any deeper, and from above it shows as a row of dots, not as a line
  const gap = useMemo(() => createMeterBoxGeometry(T.length - 0.15, 0.03, T.depth - 0.15), [])
  // the lamps on the tracks throw no shadow of their own
  const shadow = useMemo(() => softShadowGeometry([{ x: 0, y: 0, w: T.length - 0.14, h: T.depth - 0.14, soft: 0.16, drop: 0 }]), [])
  useEffect(() => () => shadow.dispose(), [shadow])
  return (
    <group>
      <mesh geometry={top} material={m.timber} position={[0, T.height - 0.02, 0]} castShadow receiveShadow />
      <mesh geometry={base} material={m.timber} position={[0, (T.height - 0.06) / 2 + 0.02, 0]} castShadow receiveShadow />
      <mesh geometry={gap} material={m.shadowGap} position={[0, 0.015, 0]} receiveShadow />
      <mesh name="soft-shadow" geometry={shadow} material={softShadowMaterial()} position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} />
    </group>
  )
}

/** `lit`: a lamp of its own shines on the table (Medium and up); the card then takes less of it, or its letters glow. */
function TableLabel({ exhibit, lit }: { exhibit: ExhibitConfig; lit: boolean }) {
  const lang = useLang()
  const size = setting('works', 'labelSize', workOf('exhibit', exhibit.id))
  const tex = useAsyncTexture(
    () =>
      createLabelTexture(
        [
          { text: loc(exhibit, 'title', lang) ?? '', style: 'title' },
          { text: translate(lang, 'exhibit.open'), style: 'meta' },
        ],
        0.16,
        0.07,
        lang,
      ),
    [exhibit, lang],
  )
  if (!tex) return null
  return (
    // it leans: its lower edge lies on the table, or the last line would sink into the wood
    <mesh scale={[size, size, 1]} position={[0.28, T.height + 0.002 + 0.035 * size * Math.sin(LEAN), T.depth / 2 - 0.07]} rotation={[-Math.PI / 2 + LEAN, 0, 0]}>
      <boxGeometry args={[0.16, 0.07, 0.003]} />
      <meshStandardMaterial map={tex} color={lit ? '#b4b4b4' : '#ffffff'} roughness={0.85} />
    </mesh>
  )
}

export function Exhibit({ exhibit }: { exhibit: ExhibitConfig }) {
  const tier = useMuseum((s) => s.tier)
  const preset = withDevOverrides(QUALITY_PRESETS[tier])
  const inspect = useMuseum((s) => s.inspect)
  const select = useMuseum((s) => s.select)
  const place = useMemo(() => tablePlacement(exhibit), [exhibit])
  const [px, , pz] = place.position
  const nx = Math.sin(place.rotationY)
  const nz = Math.cos(place.rotationY)

  useEffect(
    () =>
      registerItem({
        id: exhibit.id,
        kind: 'exhibit',
        title: exhibit.title,
        center: [px, T.height + 0.1, pz],
        normal: [nx, 0, nz],
        size: [T.length, 0.5],
        viewDistance: 1.35,
      }),
    [exhibit.id, exhibit.title, px, pz, nx, nz],
  )

  const spot = useMemo(() => {
    const mount = mountFor(exhibit.placement.surface, exhibit.placement.at)
    const target: Vec3 = [px, T.height, pz]
    const dist = Math.hypot(mount[0] - px, mount[1] - T.height, mount[2] - pz)
    return { mount, target, intensity: LIGHTING.track.tableIntensity * (dist / 3.4) ** 2, angle: Math.atan(0.62 / dist) * 1.3 }
  }, [exhibit.placement.surface, exhibit.placement.at, px, pz])

  const onBlockClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (wasDrag(e) || useMuseum.getState().phase !== 'entered') return
    inspect(exhibit.id)
  }
  const onTableClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (wasDrag(e) || useMuseum.getState().phase !== 'entered') return
    select({ kind: 'exhibit', id: exhibit.id })
    focusOn('exhibit', exhibit.id)
  }
  const pointer = (on: boolean) => (e: ThreeEvent<PointerEvent>) => {
    if (on) e.stopPropagation()
    pointAt(on ? 'open' : null)
  }

  return (
    <group>
      <group position={place.position} rotation={[0, place.rotationY, 0]}>
        <group onClick={onTableClick} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
          <DisplayTable />
          <TableLabel exhibit={exhibit} lit={preset.tableSpots} />
          <group position={[0.14, T.height, -0.02]}>
            <ImpressionSwatch motif={exhibit.placeholderMotif} inkColor={exhibit.inkColor} size={[0.3, 0.24]} />
          </group>
        </group>
        <group position={[-0.2, T.height, -0.02]} onClick={onBlockClick} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
          <ErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <Artifact3D exhibit={exhibit} />
            </Suspense>
          </ErrorBoundary>
        </group>
      </group>
      {preset.tableSpots && <TrackSpot position={spot.mount} target={spot.target} intensity={spot.intensity} angle={spot.angle} works={[{ type: 'exhibits', id: exhibit.id }]} />}
    </group>
  )
}
