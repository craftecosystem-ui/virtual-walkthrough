import { useEffect } from 'react'
import { useMuseum } from '../state/store'
import { EntryScreen } from './EntryScreen'
import { DeepZoomViewer } from './deepzoom/DeepZoomViewer'
import { HUD } from './HUD'
import { InfoPanel } from './InfoPanel'
import { Minimap, TravelFade } from './Minimap'
import { HelpOverlay } from './HelpOverlay'
import { DeepLinkHandler } from '../share/DeepLinkHandler'
import { TrailLayer } from '../trail/TrailUI'
import { ClosedNotice } from '../exhibits/ClosedRooms'
import { ProximityPrompt } from './ProximityPrompt'
import { StillComing } from './StillComing'
import { TouchJoystick } from './TouchJoystick'
import { useAmbientAudio } from './audio'
import { AuthModal } from './AuthModal'
import { SocialDrawer } from './Social'
import { TourOverlay } from '../tour/TourOverlay'
import { LivePanel } from '../live/LivePanel'
import { tour, useTour } from '../tour/engine'
import { ArrivalOverlay } from './ArrivalOverlay'
import { PhotoMode, capturePhoto, exitPhotoMode, togglePhotoMode, usePhoto } from './PhotoMode'
import { cycleTimeOfDay, useTimeOfDayPersistence } from './timeOfDay'
import { initSocial } from '../api/social'
import { startAnalytics } from '../analytics/tracker'
import { isCoarsePointer } from './HelpOverlay'
import { A11yLayer } from '../a11y/A11yLayer'
import { nothingFocused, opened } from '../a11y/focus'
import { PrintStudio } from '../studio/PrintStudio'
import { ErrorBoundary } from '../utils/ErrorBoundary'
import { StaffLayer } from '../staff/StaffGate'

function isTypingTarget(t: EventTarget | null) {
  if (!(t instanceof HTMLElement)) return false
  const tag = t.tagName
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || t.isContentEditable
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return
      const s = useMuseum.getState()
      if (s.phase !== 'entered') return
      // The 3D inspection viewer owns the keyboard while open.
      if (s.inspecting) return

      // Photo mode: only its own keys (walking / looking keep working).
      if (usePhoto.getState().on) {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') exitPhotoMode()
        else if (e.key === 'Enter') void capturePhoto()
        else if (e.key === 't' || e.key === 'T') cycleTimeOfDay()
        else return
        e.preventDefault()
        e.stopPropagation()
        return
      }

      switch (e.key) {
        case 'Escape':
          // Innermost first: help → item panel → guided tour.
          if (s.helpOpen) s.setHelpOpen(false)
          else if (s.selection) s.select(null)
          else if (useTour.getState().active) tour.exit()
          else return
          break
        case 'h':
        case 'H':
        case '?':
          s.setHelpOpen(!s.helpOpen)
          break
        case 'm':
        case 'M':
          s.setMapOpen(!s.mapOpen)
          break
        case 'l':
        case 'L':
          if (isCoarsePointer()) return
          s.setMouseLook(!s.mouseLook)
          break
        case 'p':
        case 'P':
          togglePhotoMode()
          break
        case 't':
        case 'T':
          cycleTimeOfDay()
          break
        case 'e':
        case 'E':
        case 'Enter':
          // Enter presses what has the focus; only when nothing has it does it open the work close by
          if (e.key === 'Enter' && (s.selection || !nothingFocused())) return
          if (!s.nearby || s.helpOpen) return
          opened.byKey = true
          s.select({ kind: s.nearby.kind, id: s.nearby.id })
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Releasing pointer lock (Esc, alt-tab, panel opening) always turns mouse look off. */
function usePointerLockSync() {
  useEffect(() => {
    const onChange = () => {
      const s = useMuseum.getState()
      if (!document.pointerLockElement && s.mouseLook) s.setMouseLook(false)
    }
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])
}

/** All HTML UI layered over the canvas. The root lets pointer events fall through. */
export function UIOverlay() {
  useAmbientAudio()
  useShortcuts()
  useTimeOfDayPersistence()
  usePointerLockSync()
  useEffect(() => {
    // Backend probe → social features; anonymous analytics (both no-ops on a static host).
    void initSocial()
    startAnalytics()
  }, [])
  const photo = usePhoto((s) => s.on)
  return (
    <div className={`ui-root${photo ? ' is-photo' : ''}`}>
      <ErrorBoundary fallback={null}>
        <A11yLayer />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <HUD />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <Minimap />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <ProximityPrompt />
        <ClosedNotice />
        <StillComing />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <TouchJoystick />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <TourOverlay />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <LivePanel />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <InfoPanel />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <StaffLayer />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <SocialDrawer />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <HelpOverlay />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <DeepLinkHandler />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <TrailLayer />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <AuthModal />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <PhotoMode />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <PrintStudio />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <TravelFade />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <ArrivalOverlay />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <EntryScreen />
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <DeepZoomViewer />
      </ErrorBoundary>
    </div>
  )
}
