/**
 * <Artwork config={...} /> — the reusable, data-driven artwork primitive.
 *
 * 1. loads the image and reads its intrinsic width/height
 * 2. computes image / mat / frame sizes inside maxWidth × maxHeight (no stretching)
 * 3. builds the configured frame (or frameless panel) around it
 * 4. places it on its display surface at the configured centre height
 * 5. adds its own 3000K accent spotlight on the nearest track
 * 6. registers itself for click / proximity interaction
 */
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { ArtworkConfig } from '../config/artworks'
import { resolveFrame, type FrameStyle } from '../config/frames'
import { surfacePoint, SURFACES } from '../config/layout'
import { LIGHTING } from '../config/lighting'
import { MUSEUM, type Vec3 } from '../config/museum'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { registerItem } from '../interaction/registry'
import { FadeIn } from '../effects/FadeIn'
import { coverAngle, TrackSpot } from '../lighting/TrackLight'
import { mountFor } from '../lighting/tracks'
import { createMeterBoxGeometry } from '../materials/geometry'
import { useMaterials, type MaterialKey } from '../materials/materials'
import { loc, useLang } from '../i18n'
import { createLabelTexture } from '../materials/wallGraphics'
import { focusOn } from '../navigation/focus'
import { pointAt } from '../ui/pointers'
import { useMuseum } from '../state/store'
import { setting } from '../sutradhar/settings'
import { framed, workOf } from '../sutradhar/works'
import { openExamine } from '../ui/deepzoom/deepZoomStore'
import { ErrorBoundary } from '../utils/ErrorBoundary'
import { useAsyncTexture } from '../utils/useAsyncTexture'
import { hangArtwork, tendArtworks } from './fullArtwork'
import { loadArtworkTexture, type LoadedArtworkTexture } from './artworkTexture'
import { softShadowGeometry, softShadowMaterial } from './softShadow'
import { computeArtworkLayout, type ArtworkLayout } from './frameMath'
import { wasDrag } from '../navigation/tap'

const promises = new Map<string, Promise<LoadedArtworkTexture>>()
function artworkResource(url: string, fallbackAspect: number) {
  let p = promises.get(url)
  if (!p) {
    p = loadArtworkTexture(url, fallbackAspect, 8)
    promises.set(url, p)
  }
  return p
}

const FRAME_MATERIAL: Record<string, MaterialKey> = { oak: 'oakFrame', walnut: 'walnut' }

function frameMaterial(frame: FrameStyle, m: Record<MaterialKey, THREE.Material>) {
  if (frame.material === 'paint') {
    return new THREE.MeshStandardMaterial({ color: frame.color, roughness: frame.roughness, metalness: 0 })
  }
  if (frame.material === 'brass') {
    return new THREE.MeshStandardMaterial({ color: frame.color, roughness: frame.roughness, metalness: 0.9, envMapIntensity: 1 })
  }
  return m[FRAME_MATERIAL[frame.material] ?? 'oakFrame']
}

/** Frame moulding (4 bars), mat/backing and image plane — all derived from the layout. */
export function ArtworkFrame({ layout, frame, texture, full, hovered }: { layout: ArtworkLayout; frame: FrameStyle; texture: THREE.Texture; full?: THREE.Texture | null; hovered: boolean }) {
  const m = useMaterials()
  const fw = frame.frameWidth
  const fd = frame.frameDepth
  const { outer, mat, image, imageZ } = layout

  const mouldMat = useMemo(() => (fw > 0 ? frameMaterial(frame, m) : null), [frame, fw, m])
  const matMat = useMemo(() => new THREE.MeshStandardMaterial({ color: frame.matColor, roughness: 0.92 }), [frame.matColor])
  const backingMat = useMemo(() => new THREE.MeshStandardMaterial({ color: frame.backingColor, roughness: 0.9 }), [frame.backingColor])
  const imageMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.86,
        metalness: 0,
        envMapIntensity: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [texture],
  )
  // The original takes the copy's place in the same material: no new shader, no flash.
  const shown = full ?? texture
  useEffect(() => {
    imageMat.map = shown
    imageMat.emissive.set(hovered ? '#ffffff' : '#000000')
    imageMat.emissiveMap = hovered ? shown : null
    imageMat.emissiveIntensity = hovered ? 0.06 : 0
    imageMat.needsUpdate = true
  }, [hovered, imageMat, shown])

  useEffect(
    () => () => {
      matMat.dispose()
      backingMat.dispose()
      imageMat.dispose()
      if (mouldMat && (frame.material === 'paint' || frame.material === 'brass')) mouldMat.dispose()
    },
    [matMat, backingMat, imageMat, mouldMat, frame.material],
  )

  const bars = useMemo(() => {
    if (fw <= 0) return []
    const innerH = outer.h - 2 * fw
    // metre UVs, so the wood has its true scale, and its grain runs along each bar
    const across = createMeterBoxGeometry(outer.w, fw, fd, { grainAxis: 'x' })
    const upright = createMeterBoxGeometry(fw, innerH, fd, { grainAxis: 'y' })
    return [
      { geometry: across, pos: [0, outer.h / 2 - fw / 2, fd / 2] as Vec3 },
      { geometry: across, pos: [0, -outer.h / 2 + fw / 2, fd / 2] as Vec3 },
      { geometry: upright, pos: [-outer.w / 2 + fw / 2, 0, fd / 2] as Vec3 },
      { geometry: upright, pos: [outer.w / 2 - fw / 2, 0, fd / 2] as Vec3 },
    ]
  }, [outer.w, outer.h, fw, fd])
  useEffect(() => () => bars.forEach((b) => b.geometry.dispose()), [bars])

  const framed = fw > 0
  const backDepth = framed ? Math.max(0.004, imageZ) : frame.backingDepth
  return (
    <group>
      {bars.map((b, i) => (
        <mesh key={i} geometry={b.geometry} position={b.pos} material={mouldMat!} castShadow receiveShadow />
      ))}
      {/* mat (framed) or stretched-panel backing (frameless) */}
      <mesh position={[0, 0, backDepth / 2]} material={framed && frame.matWidth > 0 ? matMat : backingMat} castShadow receiveShadow>
        <boxGeometry args={[framed ? mat.w : image.w, framed ? mat.h : image.h, backDepth]} />
      </mesh>
      <mesh position={[0, 0, imageZ + 0.0008]} material={imageMat} receiveShadow>
        <planeGeometry args={[image.w, image.h]} />
      </mesh>
    </group>
  )
}

/** Works and labels stand off the wall by a few centimetres, or millimetres; seen from the front that shows only by this. */
function SoftShadow({ layout, depth, label }: { layout: ArtworkLayout; depth: number; label: { position: Vec3; size: number } | null }) {
  const { w, h } = layout.outer
  const [lx, ly, size] = label ? [label.position[0], label.position[1], label.size] : [0, 0, 0]
  const geometry = useMemo(() => {
    const soft = Math.min(0.09, Math.max(0.035, depth * 2))
    return softShadowGeometry([
      { x: 0, y: 0, w, h, soft, drop: soft * 0.45 },
      ...(size ? [{ x: lx, y: ly, w: LABEL.w * size, h: LABEL.h * size, soft: 0.014, drop: 0.006 }] : []),
    ])
  }, [w, h, depth, lx, ly, size])
  useEffect(() => () => geometry.dispose(), [geometry])
  // a millimetre off the wall, whatever the work itself stands off it
  return <mesh name="soft-shadow" geometry={geometry} material={softShadowMaterial()} position={[0, 0, 0.001 - MUSEUM.display.wallStandOff]} raycast={() => null} />
}

const LABEL = { w: 0.24, h: 0.144 }

function WallLabel({ config, position, size }: { config: ArtworkConfig; position: Vec3; size: number }) {
  const { w, h } = LABEL
  const lang = useLang()
  const tex = useAsyncTexture(
    () =>
      createLabelTexture(
        [
          { text: loc(config, 'title', lang) ?? '', style: 'title' },
          { text: loc(config, 'tradition', lang) ?? '', style: 'meta' },
          { text: loc(config, 'artisan', lang) ?? loc(config, 'region', lang) ?? '', style: 'body' },
        ],
        w,
        h,
        lang,
      ),
    [config, lang],
  )
  if (!tex) return null
  return (
    <mesh position={position} scale={[size, size, 1]} castShadow={false} receiveShadow>
      <boxGeometry args={[w, h, 0.004]} />
      <meshStandardMaterial attach="material" map={tex} roughness={0.85} />
    </mesh>
  )
}

function LoadedArtwork({ config }: { config: ArtworkConfig }) {
  const res = use(artworkResource(config.image, config.maxWidth / config.maxHeight))
  return <ArtworkBody config={config} res={res} />
}

function ArtworkBody({ config, res }: { config: ArtworkConfig; res: LoadedArtworkTexture }) {
  const tier = useMuseum((s) => s.tier)
  const preset = withDevOverrides(QUALITY_PRESETS[tier])
  const select = useMuseum((s) => s.select)
  const setHovered = useMuseum((s) => s.setHovered)
  const [hovered, setHover] = useState(false)

  useEffect(() => {
    res.texture.anisotropy = preset.textureAnisotropy
    res.texture.needsUpdate = true
  }, [res.texture, preset.textureAnisotropy])

  const frame = useMemo(() => framed(resolveFrame(config.frame), config.id, SURFACES[config.placement.surface]?.zone), [config.frame, config.id, config.placement.surface])
  const layout = useMemo(
    () => computeArtworkLayout(res.width, res.height, frame, { maxWidth: config.maxWidth, maxHeight: config.maxHeight, physicalWidth: config.physicalWidth }),
    [res.width, res.height, frame, config.maxWidth, config.maxHeight, config.physicalWidth],
  )
  const cy = config.placement.centerHeight ?? MUSEUM.display.artworkCenterHeight
  const place = useMemo(
    () => surfacePoint(config.placement.surface, config.placement.at, cy, MUSEUM.display.wallStandOff),
    [config.placement.surface, config.placement.at, cy],
  )

  const [full, setFull] = useState<THREE.Texture | null>(null)
  useEffect(
    () => (res.missing ? undefined : hangArtwork(config.image, place.position[0], place.position[2], preset.textureAnisotropy, setFull)),
    [res.missing, config.image, place, preset.textureAnisotropy],
  )

  // Interaction registry (centre sits on the image plane).
  useEffect(() => {
    const [x, y, z] = place.position
    const [nx, , nz] = place.normal
    return registerItem({
      id: config.id,
      kind: 'artwork',
      title: config.title,
      center: [x + nx * layout.imageZ, y, z + nz * layout.imageZ],
      normal: place.normal,
      size: [layout.outer.w, layout.outer.h],
    })
  }, [config.id, config.title, place, layout])

  // Accent spotlight from the nearest track.
  const spot = useMemo(() => {
    if (config.spotlight?.enabled === false) return null
    const mount = mountFor(config.placement.surface, config.placement.at)
    const target: Vec3 = [place.position[0], cy - 0.04, place.position[2]]
    const dist = Math.hypot(mount[0] - target[0], mount[1] - target[1], mount[2] - target[2])
    const angle = coverAngle(layout.outer.w, layout.outer.h, dist, config.spotlight?.spread ?? 1)
    // Keep perceived brightness similar regardless of throw distance (inverse square).
    const intensity = (config.spotlight?.intensity ?? LIGHTING.track.artworkIntensity) * (dist / 2.2) ** 2
    return { mount, target, angle, intensity }
  }, [config.spotlight, config.placement.surface, config.placement.at, place, cy, layout.outer.w, layout.outer.h])

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (wasDrag(e) || useMuseum.getState().phase !== 'entered') return
    select({ kind: 'artwork', id: config.id })
    focusOn('artwork', config.id)
  }
  // Double-click: full-screen "Examine closely" deep-zoom viewer.
  const onDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (wasDrag(e) || useMuseum.getState().phase !== 'entered' || useMuseum.getState().inspecting) return
    openExamine(config.id)
  }
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    setHover(true)
    setHovered({ kind: 'artwork', id: config.id })
    pointAt('open')
  }
  const onOut = () => {
    setHover(false)
    setHovered(null)
    pointAt(null)
  }

  // Wall label: to the right of the work, just below centre (museum convention), unless the curators want it elsewhere.
  const own = { ...workOf('artwork', config.id), room: SURFACES[config.placement.surface]?.zone }
  const side = setting('works', 'labelSide', own)
  const labelSize = setting('works', 'labelSize', own)
  const labelOffset = layout.outer.w / 2 + 0.12 + (LABEL.w / 2) * labelSize
  const labelPos: Vec3 = [side === 'left' ? -labelOffset : labelOffset, -Math.min(0.25, layout.outer.h / 2 - 0.1), 0.002]

  const labelled = config.label !== false && side !== 'none'

  return (
    <group>
      <group position={place.position} rotation={[0, place.rotationY, 0]}>
        <FadeIn inRoom>
          <group onClick={onClick} onDoubleClick={onDoubleClick} onPointerOver={onOver} onPointerOut={onOut}>
            <ArtworkFrame layout={layout} frame={frame} texture={res.texture} full={full} hovered={hovered} />
          </group>
          {labelled && <WallLabel config={config} position={labelPos} size={labelSize} />}
          <SoftShadow layout={layout} depth={layout.depth} label={labelled ? { position: labelPos, size: labelSize } : null} />
        </FadeIn>
      </group>
      {spot && <TrackSpot position={spot.mount} target={spot.target} intensity={spot.intensity} angle={spot.angle} works={[{ type: 'artworks', id: config.id }]} />}
    </group>
  )
}

/**
 * Error-contained, suspense-loaded artwork. Image load failures already resolve to an
 * "image unavailable" card inside loadArtworkTexture; the boundary is a last resort.
 */
export function Artwork({ config }: { config: ArtworkConfig }) {
  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <LoadedArtwork config={config} />
      </Suspense>
    </ErrorBoundary>
  )
}

/** Brings the originals of the nearby cloths (fullArtwork.ts). Mounted once. */
export function FullArtworks() {
  const gl = useThree((s) => s.gl)
  const t = useRef(0)
  useFrame((_, dt) => {
    t.current += dt
    if (t.current < 0.3) return
    t.current = 0
    tendArtworks(gl)
  })
  return null
}
