/**
 * Tasteful post-processing: N8AO ambient occlusion, restrained bloom that only
 * catches emissive fixtures (threshold above white), SMAA, and Khronos PBR
 * Neutral tone mapping (colour-faithful — the standard for product/art imagery).
 */
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode, type EffectComposer as Composer } from 'postprocessing'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { useMuseum } from '../state/store'
import { isWebGPU } from '../utils/renderer'

/** For effects/Precompile.tsx, which has its programs built before the first frame. */
export const composer: { current: Composer | null } = { current: null }

export function PostFX() {
  const tier = useMuseum((s) => s.tier)
  const p = withDevOverrides(QUALITY_PRESETS[tier])
  // The postprocessing library is WebGL-only (experimental WebGPU renderer: native tone mapping only).
  if (!p.postprocessing || isWebGPU()) return null
  return (
    <EffectComposer ref={composer} multisampling={0} enableNormalPass={false}>
      {/* a wider reach (it was 0.9 m) lays a smoky cloud on a pale wall behind a table that stands well before it */}
      {p.ambientOcclusion && <N8AO aoRadius={0.35} distanceFalloff={0.6} intensity={2.2} quality={p.aoQuality} halfRes={tier !== 'ultra'} color="#1c1510" />}
      {p.bloom && <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.2} intensity={0.35} radius={0.55} />}
      {p.smaa && <SMAA />}
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  )
}
