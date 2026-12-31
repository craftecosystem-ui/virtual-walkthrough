import { PerformanceMonitor } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { LIGHTING } from './museum/config/lighting'
import { MUSEUM } from './museum/config/museum'
import { autoBounds, autoCeiling, QUALITY_ORDER, QUALITY_PRESETS, rememberAutoTier, resolutionRange, withDevOverrides } from './museum/config/quality'
import { DebugOverlay } from './museum/debug/DebugOverlay'
import { MuseumScene } from './museum/MuseumScene'
import { useArrival } from './museum/navigation/ArrivalFlight'
import { culling } from './museum/navigation/zoneCulling'
import { held } from './museum/navigation/whole'
import { useMuseum } from './museum/state/store'
import { teleport, visitor } from './museum/state/visitor'
import { useExamine } from './museum/ui/deepzoom/deepZoomStore'
import { InspectModal } from './museum/ui/InspectModal'
import { UIOverlay } from './museum/ui/UIOverlay'
import { hasWebGL, WebGLUnsupported } from './museum/ui/WebGLUnsupported'
import { ErrorBoundary } from './museum/utils/ErrorBoundary'
import { tr, useT } from './museum/i18n'
import { reportError } from './museum/utils/errorReporter'
import { webgpuGL, webgpuRequested } from './museum/utils/renderer'

// Small automation/debug handle (used by scripts/screenshots.mjs and handy in the console).
declare global {
  interface Window {
    __museum?: { teleport: typeof teleport; visitor: typeof visitor; store: typeof useMuseum; culling: typeof culling; held: typeof held; gl?: THREE.WebGLRenderer; scene?: THREE.Scene }
  }
}
window.__museum = { teleport, visitor, store: useMuseum, culling, held }

/**
 * Resolution. A tier the visitor picked is always drawn at its full resolution. Only "auto" may give way:
 *  • it starts at full resolution, and a device that can't hold ~33 fps drops ONCE to the tier's lower
 *    bound (never below one picture pixel per page pixel on Medium and up). No creeping up and down:
 *    every small change of size makes edges and weaves shimmer,
 *  • while a work is being looked at, nothing changes and the picture has its full size,
 *  • a device with headroom is not stepped UP during the visit: a tier change remounts the canvas
 *    and recompiles every shader, a freeze just after the visitor walked in. The higher tier (up to
 *    the device-class ceiling) is remembered and the next visit starts on it (config/quality.ts),
 *  • a device still too slow at the lower resolution is not stepped DOWN during the visit either: nobody is held up for
 *    seconds in the middle of a walk. The next visit starts one tier lower.
 */
const adaptive = { declined: false }

/** The 3D viewer, the deep zoom or a work's panel is open. */
function useExamining() {
  const open = useMuseum((s) => s.inspecting !== null || s.selection !== null)
  return useExamine((s) => s.artworkId !== null) || open
}

function AdaptiveQuality({ full, low, spare, onSpare }: { full: number; low: number; spare: boolean; onSpare: () => void }) {
  const quality = useMuseum((s) => s.quality)
  const phase = useMuseum((s) => s.phase)
  const tier = useMuseum((s) => s.tier)
  const flying = useArrival((s) => s.active)
  const examining = useExamining()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    // The arrival flight is the heaviest view of the visit (no culling): judge the device after it.
    if (phase !== 'entered' || flying) return
    const t = setTimeout(() => setArmed(true), 5000)
    return () => clearTimeout(t)
  }, [phase, tier, flying])
  if (quality !== 'auto' || !armed || examining) return null
  return (
    <PerformanceMonitor
      key={spare ? 'spare' : 'full'}
      ms={400}
      iterations={6}
      bounds={autoBounds}
      flipflops={4}
      onIncline={() => {
        const i = QUALITY_ORDER.indexOf(useMuseum.getState().tier)
        const ceiling = QUALITY_ORDER.indexOf(autoCeiling())
        if (adaptive.declined || spare || i >= ceiling) return
        rememberAutoTier(QUALITY_ORDER[i + 1])
      }}
      onDecline={() => {
        if (!spare && low < full) {
          onSpare()
          return
        }
        const i = QUALITY_ORDER.indexOf(useMuseum.getState().tier)
        if (i <= 0 || adaptive.declined) return
        adaptive.declined = true
        rememberAutoTier(QUALITY_ORDER[i - 1])
      }}
    />
  )
}

/** A runtime error inside the 3D scene — distinct from "no WebGL" so it isn't misdiagnosed. */
function SceneError() {
  const t = useT()
  return (
    <div className="ui-nogl" role="alert">
      <div className="ui-nogl__inner">
        <div className="ui-kicker">{t('site.kicker')}</div>
        <h1 className="ui-nogl__title">{t('site.name')}</h1>
        <p>{t('stopped.scene')}</p>
        <p>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => window.location.reload()}>
            {t('update.now')}
          </button>
        </p>
      </div>
    </div>
  )
}

export default function App() {
  const tier = useMuseum((s) => s.tier)
  const compiled = useMuseum((s) => s.sceneCompiled)
  const entered = useMuseum((s) => s.phase === 'entered')
  // The 3D viewer covers the museum: give it the whole graphics chip, so a work turns smoothly at full size.
  const viewerOpen = useMuseum((s) => s.inspecting !== null)
  const auto = useMuseum((s) => s.quality === 'auto')
  const examining = useExamining()
  const preset = withDevOverrides(QUALITY_PRESETS[tier])
  // "auto" on this tier has had to drop its resolution. Picking a tier starts afresh, as does a new tier.
  const [spareTier, setSpareTier] = useState<string | null>(null)
  const { full, low } = resolutionRange(preset.dpr, window.devicePixelRatio || 1)
  const spare = auto && spareTier === tier
  if (!auto && spareTier) setSpareTier(null)
  const [supported] = useState(hasWebGL)
  const [lost, setLost] = useState(false)

  if (!supported || lost) return <WebGLUnsupported />

  return (
    <>
      <div className="museum-canvas">
        <ErrorBoundary key={tier} fallback={<SceneError />}>
          <Canvas
            key={tier}
            frameloop={compiled && !viewerOpen ? 'always' : 'never'}
            dpr={spare && !examining ? low : full}
            // PCF ('percentage'): three r186 removed PCFSoftShadowMap (its PCF path is already filtered).
            shadows={preset.shadows ? 'percentage' : false}
            // `?renderer=webgpu` (experimental, navigator.gpu only) → WebGPURenderer with WebGL fallback.
            gl={webgpuRequested() ? (webgpuGL({ antialias: preset.antialias, toneMappingExposure: LIGHTING.exposure }) as never) : {
              antialias: preset.antialias,
              powerPreference: 'high-performance',
              stencil: false,
              toneMapping: THREE.NeutralToneMapping,
              toneMappingExposure: LIGHTING.exposure,
            }}
            // where the visitor stands: a new canvas (another quality) begins there, not at the entrance
            camera={{ fov: MUSEUM.visitor.fov, near: 0.05, far: 3000, position: [visitor.x, MUSEUM.visitor.eyeHeight, visitor.z], rotation: [visitor.pitch, visitor.yaw, 0, 'YXZ'] }}
            onCreated={({ gl, scene }) => {
              if (window.__museum) Object.assign(window.__museum, { gl, scene })
              // asking each program for its log makes the page wait for the compiler
              if (process.env.NODE_ENV === 'production' && gl.debug) gl.debug.checkShaderErrors = false
              const canvas = gl.domElement
              let restored = false
              canvas.addEventListener('webglcontextrestored', () => {
                restored = true
              })
              canvas.addEventListener('webglcontextlost', (e) => {
                e.preventDefault()
                restored = false
                // R3F disposes (and deliberately loses) the old context whenever the Canvas
                // remounts — e.g. on a quality change. Only a loss on the LIVE canvas that the
                // browser doesn't restore within a few seconds is a genuine GPU failure.
                window.setTimeout(() => {
                  if (canvas.isConnected && !restored) {
                    reportError(new Error('WebGL context lost (not restored within 3 s)'), { kind: 'webgl' })
                    setLost(true)
                  }
                }, 3000)
              })
            }}
          >
            <MuseumScene />
            <AdaptiveQuality full={full} low={low} spare={spare} onSpare={() => setSpareTier(tier)} />
          </Canvas>
        </ErrorBoundary>
      </div>
      {!compiled && entered && (
        <div
          role="status"
          style={{
            position: 'fixed',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 40,
            padding: '12px 20px',
            borderRadius: 6,
            background: 'rgba(245, 241, 232, 0.92)',
            color: '#2b2621',
            font: '500 13px/1.4 var(--font-ui)',
            letterSpacing: '0.04em',
            boxShadow: '0 12px 32px -12px rgba(43,38,33,.3)',
            pointerEvents: 'none',
          }}
        >
          {tr('hud.applyingGraphics')}
        </div>
      )}
      <UIOverlay />
      <ErrorBoundary fallback={null}>
        <InspectModal />
      </ErrorBoundary>
      <DebugOverlay />
    </>
  )
}
