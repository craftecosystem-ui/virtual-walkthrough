/** A piece fades in without another program, and leaves the materials it shares as they were (effects/fade.ts). */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { fade, FADE_MS } from '../../src/museum/effects/fade'

const material = new THREE.MeshStandardMaterial()
const known = { __version: material.version }
const gl = { properties: { get: () => known } } as unknown as THREE.WebGLRenderer
const draw = (o: THREE.Mesh) => {
  const [s, c, g] = [new THREE.Scene(), new THREE.Camera(), null as unknown as THREE.Group]
  o.onBeforeRender(gl, s, c, o.geometry, material, g)
  const during = { blending: material.blending, share: material.blendAlpha, transparent: material.transparent }
  o.onAfterRender(gl, s, c, o.geometry, material, g)
  return during
}
test('the card mixes it, the material keeps its version and is as before after each piece', () => {
  let t = 0
  const piece = new THREE.Mesh(new THREE.BoxGeometry(), material)
  const other = new THREE.Mesh(new THREE.BoxGeometry(), material)
  const end = fade(piece, () => t)
  t = FADE_MS / 4
  assert.deepEqual(draw(piece), { blending: THREE.CustomBlending, share: 0.25, transparent: false })
  assert.equal(material.version, known.__version)
  assert.deepEqual([material.blending, material.blendSrc, material.blendDst, material.blendAlpha], [THREE.NormalBlending, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor, 0])
  assert.equal(draw(other).blending, THREE.NormalBlending)
  assert.ok(piece.renderOrder > other.renderOrder, 'after what stands behind it')
  t = FADE_MS
  assert.equal(draw(piece).blending, THREE.NormalBlending)
  end()
  assert.equal(piece.renderOrder, 0)
})
test('a material changed meanwhile gets the program of a solid one', () => {
  const piece = new THREE.Mesh(new THREE.BoxGeometry(), material)
  const end = fade(piece, () => 0)
  material.needsUpdate = true
  assert.equal(draw(piece).blending, THREE.NormalBlending)
  end()
})
