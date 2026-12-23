/**
 * Shadow edges without noise.
 *
 * three's PCF filter turns its five samples by a random angle per screen pixel. The grain belongs to the
 * screen, not to the wall, so every soft shadow edge crawls as soon as the visitor turns or a model spins.
 * This replaces the filter with a 5 × 5 texel tent (nine bilinear looks weighted to cover twenty-five):
 * about the same softness, and nothing in it depends on the pixel.
 */
import * as THREE from 'three'

const NOISE = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;'

const TENT = /* glsl */ `
				vec2 texel = vec2( 1.0 ) / shadowMapSize;
				vec2 uv = shadowCoord.xy * shadowMapSize + 0.5;
				vec2 cell = floor( uv );
				vec2 f = uv - cell;
				vec2 at = ( cell - 0.5 ) * texel;
				vec2 w0 = 4.0 - 3.0 * f;
				vec2 w2 = 1.0 + 3.0 * f;
				vec2 u0 = ( ( 3.0 - 2.0 * f ) / w0 - 2.0 ) * texel;
				vec2 u1 = ( ( 3.0 + f ) / 7.0 ) * texel;
				vec2 u2 = ( f / w2 + 2.0 ) * texel;
				float z = shadowCoord.z;
				shadow = (
					w0.x * w0.y * texture( shadowMap, vec3( at + vec2( u0.x, u0.y ), z ) ) +
					7.0 * w0.y * texture( shadowMap, vec3( at + vec2( u1.x, u0.y ), z ) ) +
					w2.x * w0.y * texture( shadowMap, vec3( at + vec2( u2.x, u0.y ), z ) ) +
					7.0 * w0.x * texture( shadowMap, vec3( at + vec2( u0.x, u1.y ), z ) ) +
					49.0 * texture( shadowMap, vec3( at + u1, z ) ) +
					7.0 * w2.x * texture( shadowMap, vec3( at + vec2( u2.x, u1.y ), z ) ) +
					w0.x * w2.y * texture( shadowMap, vec3( at + vec2( u0.x, u2.y ), z ) ) +
					7.0 * w2.y * texture( shadowMap, vec3( at + vec2( u1.x, u2.y ), z ) ) +
					w2.x * w2.y * texture( shadowMap, vec3( at + vec2( u2.x, u2.y ), z ) )
				) / 144.0;
`

/** The chunk with its first (directional and spot) PCF filter replaced, or null when three's source has changed shape. */
export function withoutShadowNoise(chunk: string): string | null {
  const noise = chunk.indexOf(NOISE)
  const start = chunk.lastIndexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;', noise)
  const tail = ') * 0.2;'
  const end = chunk.indexOf(tail, noise)
  if (noise < 0 || start < 0 || end < 0) return null
  return chunk.slice(0, start) + TENT + chunk.slice(end + tail.length)
}

const chunks = THREE.ShaderChunk as Record<string, string>
const still = withoutShadowNoise(chunks.shadowmap_pars_fragment)
// Unknown three version: keep its own filter (tests/unit/still-picture.test.ts fails, so an upgrade can't miss it).
if (still) chunks.shadowmap_pars_fragment = still
