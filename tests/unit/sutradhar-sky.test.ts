/** What curators decide about sky, walking and sound in Sutradhar. */
import assert from 'node:assert/strict'
import { afterEach, it } from 'node:test'
import * as THREE from 'three'
import { curatedSky, nightSkyUniforms, patchNightSky, phaseOf } from '../../src/museum/lighting/nightSky'
import { offered } from '../../src/museum/sutradhar/hours'
import { hold } from '../../src/museum/sutradhar/settings'

const row = (key: string, json: unknown, scope = 'museum') => ({ scope, key, json })
afterEach(() => hold(undefined))

it('draws the moon and the stars that were made when nothing is set', () => {
  const mat = new THREE.ShaderMaterial({ fragmentShader: 'uniform float time;\nvec3 texColor = ( Lin + L0 ) * 0.04 + sundiscColor + vec3( 0.0, 0.0003, 0.00075 );' })
  patchNightSky(mat)
  const u = [...nightSkyUniforms][0]
  curatedSky(u, 1, 0.016)
  assert.deepEqual([u.starShare.value, u.eveningShare.value, ...u.moonEdge.value.toArray(), u.moonPhase.value], [1, 1, 0.99984, 0.99991, 0.5])
  assert.match(mat.fragmentShader, /if \( moonPhase == 0\.5 \) return 1\.0;/)
  hold([row('sky.moon', 3), row('sky.stars', 0), row('sky.moonPhase', 'half')])
  for (let i = 0; i < 600; i++) curatedSky(u, 1, 0.05)
  assert.deepEqual([u.starShare.value, u.moonPhase.value], [0, 0.25])
  // three times the radius
  assert.ok(Math.abs(Math.acos(u.moonEdge.value.y) / Math.acos(0.99991) - 3) < 0.01)
})

it('knows the phase of the moon', () => {
  const near = (iso: string, p: number) => { const d = Math.abs(phaseOf(Date.parse(iso)) - p); return Math.min(d, 1 - d) < 0.025 }
  assert.ok(near('2024-01-25T17:54:00Z', 0.5), 'full')
  assert.ok(near('2024-04-08T18:21:00Z', 0), 'new')
  assert.ok(near('2024-02-16T15:01:00Z', 0.25), 'first quarter')
})

it('offers the hours the curators chose, in the order of the day', () => {
  const all = ['morning', 'midday', 'golden', 'dusk', 'night'].map((value) => ({ value }))
  assert.equal(offered(all), all)
  hold([row('sky.hours', ['night', 'morning'])])
  assert.deepEqual(offered(all).map((o) => o.value), ['morning', 'night'])
  hold([row('sky.hourChoice', false)])
  assert.equal(offered(all).length, 0)
})
