/**
 * GRAPHICS QUALITY PRESETS
 *
 * Progressive strategy: every tier is stable rasterised PBR. Higher tiers add
 * shadow resolution, ambient occlusion, bloom on emissive fixtures and
 * real-time planar floor reflections. "auto" starts at a device-appropriate
 * tier; if the frame rate stays low, the next visit starts one tier lower.
 */

import { setting } from '../sutradhar/settings'

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra'
export type QualitySetting = QualityTier | 'auto'

export interface QualityPreset {
  label: string
  /** Device-pixel-ratio range: always the upper bound, unless "auto" has to give way (App.tsx). At least 1 from Medium up. */
  dpr: [number, number]
  shadows: boolean
  shadowMapSize: number
  /** Soft (PCF-soft) vs hard shadows. */
  softShadows: boolean
  postprocessing: boolean
  ambientOcclusion: boolean
  aoQuality: 'performance' | 'low' | 'medium' | 'high' | 'ultra'
  bloom: boolean
  smaa: boolean
  /** Rendered planar reflections on the oak floor (drei MeshReflectorMaterial). */
  floorReflections: boolean
  /** Accent spotlights on hand-block tables. */
  tableSpots: boolean
  /** Number of real SpotLights shared between all track fixtures (nearest first). */
  spotPool: number
  /** Rect-area cove lights (costly per-fragment). */
  areaLights: boolean
  textureAnisotropy: number
  /** Procedural texture resolution (px). */
  textureSize: number
  antialias: boolean
  /** Per-zone irradiance/reflection probes (lighting/ZoneProbes.tsx) — experimental, also needs `?probes`. */
  zoneProbes: boolean
  /** Probe cube resolution (px per face). */
  probeSize: number
  /** Photo mode path-traces the still view by default (experimental: off everywhere; photo-bar toggle opts in). */
  pathTracing: boolean
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    label: 'Low',
    dpr: [0.75, 1],
    shadows: false,
    shadowMapSize: 1024,
    softShadows: false,
    postprocessing: false,
    ambientOcclusion: false,
    aoQuality: 'performance',
    bloom: false,
    smaa: false,
    floorReflections: false,
    tableSpots: false,
    spotPool: 6,
    areaLights: false,
    textureAnisotropy: 2,
    textureSize: 512,
    antialias: false,
    zoneProbes: false,
    probeSize: 32,
    pathTracing: false,
  },
  medium: {
    label: 'Medium',
    dpr: [1, 1.25],
    shadows: true,
    shadowMapSize: 2048,
    softShadows: true,
    // No composer on Medium: native MSAA + renderer tone mapping is ~2x faster on integrated GPUs.
    postprocessing: false,
    ambientOcclusion: false,
    aoQuality: 'performance',
    bloom: false,
    smaa: true,
    floorReflections: false,
    tableSpots: true,
    spotPool: 10,
    areaLights: true,
    textureAnisotropy: 4,
    textureSize: 1024,
    antialias: true,
    zoneProbes: true,
    probeSize: 64,
    pathTracing: false,
  },
  high: {
    label: 'High',
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 4096,
    softShadows: true,
    postprocessing: true,
    ambientOcclusion: true,
    aoQuality: 'performance',
    bloom: true,
    smaa: true,
    floorReflections: false,
    tableSpots: true,
    spotPool: 12,
    areaLights: true,
    textureAnisotropy: 8,
    textureSize: 1024,
    antialias: false,
    zoneProbes: true,
    probeSize: 128,
    pathTracing: false,
  },
  ultra: {
    label: 'Ultra',
    dpr: [1, 2],
    shadows: true,
    shadowMapSize: 4096,
    softShadows: true,
    postprocessing: true,
    ambientOcclusion: true,
    aoQuality: 'high',
    bloom: true,
    smaa: true,
    floorReflections: true,
    tableSpots: true,
    spotPool: 14,
    areaLights: true,
    textureAnisotropy: 16,
    textureSize: 2048,
    antialias: false,
    zoneProbes: true,
    probeSize: 128,
    pathTracing: false,
  },
}

/** Resolutions for a tier on a screen of `device` pixels per page pixel: the full one, and the one "auto" may fall back to. */
export function resolutionRange([lo, hi]: [number, number], device: number) {
  const full = Math.min(Math.max(lo, device), hi)
  return { full, low: Math.min(lo, full) }
}

/* What the curators take back, on every tier (sutradhar/settings.ts). Read while this module loads: it is part of the scene. */
for (const [quality, p] of Object.entries(QUALITY_PRESETS)) {
  if (!setting('quality', 'shadows', { quality })) p.shadows = false
  if (!setting('quality', 'mirrors', { quality })) p.floorReflections = false
  if (!setting('quality', 'glow', { quality })) p.bloom = false
  const finest = setting('quality', 'finest', { quality })
  p.dpr = [Math.min(p.dpr[0], finest), Math.min(p.dpr[1], finest)]
}

export const QUALITY_ORDER: QualityTier[] = ['low', 'medium', 'high', 'ultra']

/**
 * Pick a starting tier for "auto": the device's own signals, unless an earlier visit learnt better
 * (App.tsx AdaptiveQuality remembers the tier a device could hold, up to autoCeiling(), so the
 * tier is settled at the start and never changed during a visit, which rebuilds the canvas).
 */
export function detectInitialTier(): QualityTier {
  if (typeof window === 'undefined') return 'high'
  const remembered = rememberedAutoTier()
  if (setting('quality', 'start') !== 'auto') {
    // the curators' wish; what an earlier visit learnt may only lower it
    const start = detectDeviceTier()
    return remembered && QUALITY_ORDER.indexOf(remembered) < QUALITY_ORDER.indexOf(start) ? remembered : start
  }
  return remembered && QUALITY_ORDER.indexOf(remembered) <= QUALITY_ORDER.indexOf(autoCeiling()) ? remembered : detectDeviceTier()
}

const AUTO_TIER_KEY = 'museum.autoTier'
/** The tier the next visit on this browser should start on (App.tsx AdaptiveQuality). */
export function rememberAutoTier(t: QualityTier) {
  try {
    localStorage.setItem(AUTO_TIER_KEY, t)
  } catch {
    /* storage unavailable */
  }
}
function rememberedAutoTier(): QualityTier | null {
  try {
    const t = localStorage.getItem(AUTO_TIER_KEY)
    return t && (QUALITY_ORDER as readonly string[]).includes(t) ? (t as QualityTier) : null
  } catch {
    return null
  }
}

/** The starting tier from coarse device signals alone. */
function detectDeviceTier(): QualityTier {
  if (typeof window === 'undefined') return 'high'
  const own = ownTier(), phone = window.matchMedia?.('(pointer: coarse)').matches ? setting('quality', 'startPhone') : 'auto'
  const wish = phone === 'auto' ? setting('quality', 'start') : phone
  if (wish === 'auto') return own
  // never above what the device can hold: a touch device stays at its own tier, others may climb as far as Auto may
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const most = coarse ? own : autoCeiling()
  return QUALITY_ORDER[Math.min(QUALITY_ORDER.indexOf(wish), QUALITY_ORDER.indexOf(most))]
}

function ownTier(): QualityTier {
  if (typeof window === 'undefined') return 'high'
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const small = Math.min(window.screen.width, window.screen.height) < 820
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  if (coarse && small) return 'low'
  if (coarse || (mem !== undefined && mem <= 4)) return 'medium'
  const cls = gpuClass()
  // Integrated / mobile GPUs: start at Medium (measured ~55-60 fps on Iris Xe vs ~20 on High).
  if (cls === 'integrated') return 'medium'
  if (cls === 'flagship') return 'ultra'
  return 'high'
}

export type GpuClass = 'integrated' | 'discrete' | 'flagship' | 'unknown'

/** Coarse GPU class from the WebGL renderer string (used for the starting tier and the auto ceiling). */
export function gpuClass(r = gpuRenderer()): GpuClass {
  if (!r) return 'unknown'
  if (/rtx\s?(20[6-9]0|30\d0|40\d0|50\d0)|rx\s?(6[7-9]\d0|7[6-9]\d0|9\d{3})|radeon pro w\d|apple m\d\s?(pro|max|ultra)|arc a7/i.test(r)) return 'flagship'
  if (/nvidia|geforce|quadro|rtx|radeon(\s?\(tm\))? (rx(?! vega \d+ graphics)|pro)|arc a|apple m\d/i.test(r)) return 'discrete'
  if (isIntegratedGPU(r)) return 'integrated'
  return 'unknown'
}

/**
 * Highest tier "auto" may climb to on this device class. With vsync the frame rate
 * saturates at the display refresh, so "holding 60 fps" says nothing about headroom on
 * weak GPUs — integrated GPUs therefore stay at their starting tier (measured: Iris Xe
 * holds 60 fps on Medium but ~20 fps on High), only discrete GPUs may climb.
 */
export function autoCeiling(): QualityTier {
  // Touch devices (phones/tablets; iOS reports an 'unknown' "Apple GPU") never climb: each tier
  // change rebuilds the WebGL context, and repeated rebuilds get the tab killed on iOS Safari.
  if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) return ownTier()
  const c = gpuClass()
  if (c === 'flagship' || c === 'discrete') return 'ultra'
  if (c === 'integrated') return 'medium'
  return 'high'
}

let gpuName: string | null = null
export function gpuRenderer(): string {
  if (gpuName !== null) return gpuName
  try {
    const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    gpuName = ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    gpuName = ''
  }
  return gpuName
}

const BUILT_IN_RADEON = /radeon(\s?\(tm\))? (graphics|vega|r[2-7] graphics|\d{3}m\b)|vega \d+ graphics/i

function isIntegratedGPU(r: string) {
  return BUILT_IN_RADEON.test(r) || /intel|iris|uhd|mali|adreno|powervr|swiftshader|llvmpipe|microsoft basic/i.test(r)
}

export const autoBounds = (refresh: number): [slow: number, quick: number] => [Math.max(24, Math.min(34, refresh * 0.55)), Math.max(55, refresh * 0.95)]

/**
 * Dev-only profiling overrides, e.g. `?quality=high&fx=0&shadows=0&area=0&ao=0&dpr=1`.
 * Ignored in production builds.
 */
export function withDevOverrides(p: QualityPreset): QualityPreset {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return p
  const q = new URLSearchParams(window.location.search)
  const flag = (k: string) => (q.has(k) ? q.get(k) !== '0' : undefined)
  const out = { ...p }
  if (flag('fx') !== undefined) out.postprocessing = flag('fx')!
  if (flag('shadows') !== undefined) out.shadows = flag('shadows')!
  if (flag('area') !== undefined) out.areaLights = flag('area')!
  if (flag('ao') !== undefined) out.ambientOcclusion = flag('ao')!
  if (flag('bloom') !== undefined) out.bloom = flag('bloom')!
  if (q.has('dpr')) out.dpr = [Number(q.get('dpr')), Number(q.get('dpr'))]
  return out
}
