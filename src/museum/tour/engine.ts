/**
 * Guided-tour engine: walks the visitor from stop to stop (collision-aware routes through
 * doorways, fade-teleport for long hops), faces the subject, lingers while the caption is
 * shown (optionally narrated with speechSynthesis) and moves on.
 *
 * Any manual movement (keys, joystick, click-to-walk, minimap travel) pauses the tour;
 * `resume()` re-plans from wherever the visitor is.
 */
import { create } from 'zustand'
import { TOUR, TOUR_STOPS, type TourStop, type TourView } from '../config/tour'
import { closedAt } from '../sutradhar/rooms'
import { itemSummary } from '../ui/items'
import { MUSEUM } from '../config/museum'
import { useMuseum, type TimeOfDay } from '../state/store'
import { teleport, visitor, yawToRad, type WalkTarget } from '../state/visitor'
import { held } from '../navigation/whole'
import { travel } from '../ui/Minimap'
import { track } from '../analytics/tracker'
import { pathLength, planPath, type P2 } from './pathing'
import { getLang, useLangStore, type Lang } from '../i18n'
import { hasTourTranslation, readingTime, tourField } from '../i18n/tourText'
import { setting } from '../sutradhar/settings'
import { hasVoice, talk } from '../ui/voice'

const DEG = Math.PI / 180
/** Switch to the next waypoint this close to the current one (keeps the walk fluid). */
const HANDOFF = 0.6
/** Moving further than this from the stop while viewing counts as taking over. */
const DRIFT = 0.45

export type TourPhase = 'walking' | 'viewing' | 'done'

interface TourState {
  active: boolean
  index: number
  phase: TourPhase
  paused: boolean
  /** Why the tour paused (shown as a hint). */
  pauseReason: 'user' | 'manual' | null
  narration: boolean
  /** 0–1 progress through the current stop's dwell. */
  progress: number
}

export const useTour = create<TourState>(() => ({
  active: false,
  index: 0,
  phase: 'walking',
  paused: false,
  pauseReason: null,
  narration: false,
  progress: 0,
}))

if (setting('sound', 'guide')) useTour.setState({ narration: true })

/* ------------------------------------------------------------------ */
/* Internal run state                                                  */
/* ------------------------------------------------------------------ */

const run = {
  raf: 0,
  path: [] as P2[],
  seg: 0,
  target: null as WalkTarget | null,
  view: null as TourView | null,
  dwellMs: 0,
  elapsed: 0,
  last: 0,
  speaking: false,
  manualAt: 0,
  travelToken: 0,
  lastProgress: -1,
}

const set = useTour.setState
const get = useTour.getState

/* ------------------------------------------------------------------ */
/* Manual-input detection                                              */
/* ------------------------------------------------------------------ */

const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])
let listening = false
function listen() {
  if (listening) return
  listening = true
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
    if (MOVE_KEYS.has(e.key.toLowerCase())) run.manualAt = performance.now()
  })
}

const manualInput = () => performance.now() - run.manualAt < 400 || Math.abs(visitor.joystick.x) + Math.abs(visitor.joystick.y) > 0.05

/* ------------------------------------------------------------------ */
/* Narration                                                           */
/* ------------------------------------------------------------------ */

let narrationEl: HTMLAudioElement | null = null

/** The language a stop's caption is in: the visitor's where it is translated, else English. */
const spokenIn = (stop: TourStop, lang: Lang): Lang => (hasTourTranslation(stop, lang) ? lang : 'en')
/** Whether the captions can be read aloud: a voice of the visitor's language, or a recording. Without one they are captions only. */
export const canNarrate = (lang: Lang) => TOUR_STOPS.some((s) => s.narrationAudio?.[lang] || hasVoice(spokenIn(s, lang)))

let hush: (() => void) | null = null
function speakSynth(stop: TourStop, lang: Lang) {
  const own = spokenIn(stop, lang)
  run.speaking = true
  hush = talk(`${tourField(stop, 'title', own)}. ${tourField(stop, 'text', own)}`, own, setting('sound', 'pace', { lang: own }), () => {
    run.speaking = false
  })
  if (!hush) run.speaking = false
}

function speak(stop: TourStop) {
  stopSpeaking()
  if (!get().narration) return
  const lang = getLang()
  // Recorded audio-guide narration (per language) wins over speech synthesis.
  const url = stop.narrationAudio?.[lang]
  if (url) {
    try {
      const el = new Audio(url)
      narrationEl = el
      el.onended = () => {
        run.speaking = false
      }
      el.onerror = () => {
        if (narrationEl !== el) return
        narrationEl = null
        run.speaking = false
        speakSynth(stop, lang)
      }
      run.speaking = true
      void el.play().catch(() => el.onerror?.(new Event('error')))
      return
    } catch {
      /* fall through to synthesis */
    }
  }
  try {
    speakSynth(stop, lang)
  } catch {
    run.speaking = false
  }
}

/**
 * Reads something aloud outside the tour (ui/Listen.tsx): the recording at `url`, or else `texts`, one after another, each with
 * the device's voice for its own language; one without a voice is left out. `done` once, at the end. Returns what stops it.
 */
export function readAloud(texts: { text: string; as: Lang }[], url: string | undefined, done: () => void): () => void {
  let over = false
  let el: HTMLAudioElement | null = null
  let quiet: (() => void) | null = null
  const finish = () => {
    if (over) return
    over = true
    done()
  }
  const voice = (i: number) => {
    if (over) return
    if (i >= texts.length) return finish()
    const { text, as } = texts[i]
    quiet = talk(text, as, setting('sound', 'pace', { lang: as }), (whole) => (whole ? voice(i + 1) : finish()))
    if (!quiet) voice(i + 1)
  }
  if (url) {
    el = new Audio(url)
    el.onended = finish
    // a recording that cannot be had is read by the device, once
    const failed = () => {
      if (!el) return
      el = null
      voice(0)
    }
    el.onerror = failed
    void el.play().catch(failed)
  } else voice(0)
  return () => {
    if (over) return
    over = true
    if (el) {
      el.onerror = null
      el.pause()
      el = null
    } else quiet?.()
  }
}

function stopSpeaking() {
  run.speaking = false
  if (narrationEl) {
    try {
      narrationEl.onerror = null
      narrationEl.pause()
    } catch {
      /* ignore */
    }
    narrationEl = null
  }
  hush?.()
  hush = null
}

/* ------------------------------------------------------------------ */
/* Walking                                                             */
/* ------------------------------------------------------------------ */

function clearWalk() {
  if (run.target && visitor.walkTarget && sameTarget(visitor.walkTarget, run.target)) visitor.walkTarget = null
  run.target = null
  run.path = []
  run.seg = 0
}

const sameTarget = (a: WalkTarget, b: WalkTarget) => a === b || (a.x === b.x && a.z === b.z && a.onArrive === b.onArrive)

function aimSegment() {
  const p = run.path[run.seg]
  const view = run.view!
  const lastSeg = run.seg === run.path.length - 1
  let t: WalkTarget
  if (lastSeg) {
    t = { x: p.x, z: p.z, yaw: yawToRad(view.yawDeg), pitch: (view.pitchDeg ?? 0) * DEG, onArrive: arrive }
  } else {
    const dx = p.x - visitor.x
    const dz = p.z - visitor.z
    t = { x: p.x, z: p.z, yaw: Math.atan2(-dx, -dz), pitch: 1.5 * DEG, onArrive: advanceSegment }
  }
  run.target = t
  visitor.walkTarget = t
}

function advanceSegment() {
  if (!get().active || get().phase !== 'walking' || get().paused) return
  if (run.seg < run.path.length - 1) {
    run.seg++
    aimSegment()
  }
}

/** Fade out, place the visitor at the stop, fade in, then arrive. */
function jumpTo(view: TourView) {
  clearWalk()
  const token = ++run.travelToken
  let moved = false
  const move = () => {
    moved = true
    if (token !== run.travelToken) return
    teleport(view.x, view.z, view.yawDeg, view.pitchDeg ?? 0)
    window.setTimeout(() => {
      if (token === run.travelToken && get().active && get().phase === 'walking') arrive()
    }, 250)
  }
  // held until what is seen from there is whole: it is made by itself then
  if (!travel(move, view)) return
  // travel() ignores calls while another fade runs: fall back to a direct move.
  window.setTimeout(() => {
    if (!moved && token === run.travelToken) move()
  }, 1400)
}

/** A stop in a room that is closed, or about a work that is not shown now, is passed over (sutradhar/settings.ts). */
const passed = (s: TourStop) => closedAt(s.view.x, s.view.z) || (!!s.item && !itemSummary(s.item.kind, s.item.id))
function showable(i: number): number {
  let k = i
  while (k < TOUR_STOPS.length && passed(TOUR_STOPS[k])) k++
  return k
}

function goStop(i: number) {
  i = showable(i)
  const stop = TOUR_STOPS[i]
  if (!stop) {
    if (get().active) set({ phase: 'done', progress: 1 })
    return
  }
  run.travelToken++
  stopSpeaking()
  clearWalk()
  run.view = stop.view
  run.elapsed = 0
  run.lastProgress = -1
  set({ index: i, phase: 'walking', paused: false, pauseReason: null, progress: 0 })

  const from = { x: visitor.x, z: visitor.z }
  const path = planPath(from, stop.view)
  // Reduced motion: never glide the camera between stops — soft fade-cut instead.
  if (!path || pathLength(from, path) > TOUR.teleportBeyond || useMuseum.getState().reducedMotion) {
    jumpTo(stop.view)
    return
  }
  run.path = path
  run.seg = 0
  aimSegment()
}

/** The hour before the first stop that has one of its own: it comes back when the tour ends, unless the visitor chose another. */
let hourBefore: { was: TimeOfDay; shown: TimeOfDay } | null = null
function showHour(time?: string) {
  const m = useMuseum.getState()
  if (!isHour(time) || m.timeOfDay === time) return
  hourBefore = { was: hourBefore?.was ?? m.timeOfDay, shown: time }
  m.setTimeOfDay(time)
}
function hourBack() {
  const m = useMuseum.getState(), h = hourBefore
  hourBefore = null
  if (h && m.timeOfDay === h.shown) m.setTimeOfDay(h.was)
}
const isHour = (v: unknown): v is TimeOfDay => typeof v === 'string' && ['morning', 'midday', 'golden', 'dusk', 'night'].includes(v)

function arrive() {
  const s = get()
  if (!s.active || s.phase !== 'walking') return
  run.travelToken++
  run.target = null
  run.path = []
  const stop = TOUR_STOPS[s.index]
  run.dwellMs = (stop.dwellSec ?? TOUR.dwellSec) * 1000 * readingTime(stop, getLang())
  run.elapsed = 0
  set({ phase: 'viewing', progress: 0 })
  showHour(stop.cue?.time)
  speak(stop)
}

function finishStop() {
  const s = get()
  if (showable(s.index + 1) >= TOUR_STOPS.length) {
    set({ phase: 'done', progress: 1 })
    track('tour_complete', { meta: { stops: TOUR_STOPS.length } })
    return
  }
  goStop(s.index + 1)
}

function pauseFor(reason: 'user' | 'manual') {
  const s = get()
  if (!s.active || s.paused || s.phase === 'done') return
  run.travelToken++ // cancel pending fade-arrivals
  if (s.phase === 'walking') clearWalk()
  stopSpeaking()
  set({ paused: true, pauseReason: reason })
}

/* ------------------------------------------------------------------ */
/* Frame loop                                                          */
/* ------------------------------------------------------------------ */

function tick(now: number) {
  run.raf = requestAnimationFrame(tick)
  const dt = Math.min(100, now - (run.last || now))
  run.last = now
  const s = get()
  if (!s.active || s.paused || s.phase === 'done') return
  const st = useMuseum.getState()
  if (st.inspecting) {
    pauseFor('manual')
    return
  }

  if (s.phase === 'walking') {
    if (!run.target) {
      // fading, or waiting for the next room to be whole
      if (held.go && manualInput()) pauseFor('manual')
      return
    }
    const cur = visitor.walkTarget
    if (!cur || !sameTarget(cur, run.target)) {
      if (cur && cur.x === run.target.x && cur.z === run.target.z) {
        // Visitor looked around mid-walk (yaw override stripped): keep going.
        run.target = cur
      } else if (cur || manualInput()) {
        pauseFor('manual') // click-to-walk, keys or joystick
        return
      } else {
        // The controller gave up (blocked): never get stuck — fade to the stop instead.
        jumpTo(run.view!)
        return
      }
    }
    // Early hand-off to the next waypoint so the walk does not stop at every corner.
    if (run.seg < run.path.length - 1) {
      const p = run.path[run.seg]
      if (Math.hypot(p.x - visitor.x, p.z - visitor.z) < HANDOFF) advanceSegment()
    }
    return
  }

  // viewing
  const v = run.view!
  if (manualInput() || Math.hypot(visitor.x - v.x, visitor.z - v.z) > DRIFT + MUSEUM.visitor.collisionRadius) {
    pauseFor('manual')
    return
  }
  if (st.selection) return // reading the info panel: hold the stop
  if (run.speaking) {
    run.elapsed = Math.min(run.elapsed + dt, run.dwellMs * 0.9)
  } else {
    run.elapsed += dt
  }
  const progress = Math.min(1, run.elapsed / run.dwellMs)
  if (Math.abs(progress - run.lastProgress) > 0.01) {
    run.lastProgress = progress
    set({ progress })
  }
  if (run.elapsed >= run.dwellMs) finishStop()
}

/* ------------------------------------------------------------------ */
/* Public controls                                                     */
/* ------------------------------------------------------------------ */

export const tour = {
  start(index = 0) {
    if (typeof window === 'undefined') return
    listen()
    const m = useMuseum.getState()
    m.select(null)
    m.setHelpOpen(false)
    m.setDrawer(null)
    if (!get().active) track('tour_start', { meta: { from: TOUR_STOPS[index]?.id ?? '' } })
    set({ active: true })
    cancelAnimationFrame(run.raf)
    run.last = 0
    run.raf = requestAnimationFrame(tick)
    goStop(Math.max(0, Math.min(TOUR_STOPS.length - 1, index)))
  },
  /** Idempotent: safe to call at any point (mid-walk, mid-fade, while narrating, twice). */
  exit() {
    hourBack()
    run.travelToken++ // cancels pending fade-arrivals and the jumpTo fallback
    cancelAnimationFrame(run.raf)
    run.raf = 0
    stopSpeaking()
    clearWalk()
    run.view = null
    run.elapsed = 0
    set({ active: false, paused: false, pauseReason: null, phase: 'walking', progress: 0 })
  },
  pause() {
    pauseFor('user')
  },
  resume() {
    const s = get()
    if (!s.active) return
    if (s.phase === 'done') return
    const v = run.view
    const away = !v || Math.hypot(visitor.x - v.x, visitor.z - v.z) > DRIFT
    if (s.phase === 'walking' || away) {
      goStop(s.index) // re-plan from here
    } else {
      set({ paused: false, pauseReason: null })
      if (run.elapsed < run.dwellMs * 0.5) speak(TOUR_STOPS[s.index])
    }
  },
  toggle() {
    if (get().paused) tour.resume()
    else tour.pause()
  },
  next() {
    const s = get()
    if (!s.active) return
    if (showable(s.index + 1) < TOUR_STOPS.length) goStop(s.index + 1)
  },
  prev() {
    const s = get()
    if (!s.active) return
    let k = s.index - 1
    while (k > 0 && passed(TOUR_STOPS[k])) k--
    goStop(Math.max(0, k))
  },
  restart() {
    tour.start(0)
  },
  setNarration(on: boolean) {
    set({ narration: on && canNarrate(getLang()) })
    if (!on) stopSpeaking()
    else {
      const s = get()
      if (s.active && s.phase === 'viewing' && !s.paused) speak(TOUR_STOPS[s.index])
    }
  },
}

// Automation / console handle (like window.__museum in App.tsx).
if (typeof window !== 'undefined') {
  ;(window as unknown as { __tour?: unknown }).__tour = { tour, useTour, stops: TOUR_STOPS }
}

// Changing language mid-stop re-reads the caption in the new language.
if (typeof window !== 'undefined') {
  useLangStore.subscribe((st, prev) => {
    if (st.lang === prev.lang) return
    const s = get()
    if (s.active && s.phase === 'viewing') run.dwellMs = (TOUR_STOPS[s.index].dwellSec ?? TOUR.dwellSec) * 1000 * readingTime(TOUR_STOPS[s.index], st.lang)
    if (s.active && s.narration && s.phase === 'viewing' && !s.paused) speak(TOUR_STOPS[s.index])
  })
}
