/**
 * Letters laid on a wall as transparent ink. Drawn straight to the screen (Low, Medium), a thin stroke that covers half a
 * pixel is mixed with the wall in the values one sees. High and Ultra draw into a linear target first (effects/PostFX.tsx),
 * where the same stroke comes out much paler. There its cover is raised, so that dark ink ends as dark as on Medium.
 * three.js defines TONE_MAPPING only where a material draws straight to the screen.
 */
import type * as THREE from 'three'

const COVER = /* glsl */ `
#include <opaque_fragment>
#ifndef TONE_MAPPING
  gl_FragColor.a = 1.0 - pow(1.0 - clamp(gl_FragColor.a, 0.0, 1.0), 2.2);
#endif`

/** Props for the material of dark letters on a light wall. */
export const wallInk = {
  onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', COVER)
  },
  customProgramCacheKey: () => 'wall-ink',
}
