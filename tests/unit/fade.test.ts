/** A piece fades in without another program, and leaves the materials it shares as they were (effects/fade.ts). */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { fade, FADE_MS, SHADOW_MS } from '../../src/museum/effects/fade'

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
  const quarter = draw(piece)
  assert.deepEqual([quarter.blending, quarter.transparent], [THREE.CustomBlending, false])
  assert.ok(quarter.share > 0.4 && quarter.share < 0.5, 'as the eye sees it, not as light adds up')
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
test('its shadow comes with it, once, and is kept when it goes meanwhile', () => {
  let t = 0
  let asked = 0
  const piece = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
  const plain = new THREE.Mesh(new THREE.BoxGeometry(), material)
  piece.castShadow = true
  piece.add(plain)
  const end = fade(piece, () => t, () => asked++)
  draw(piece)
  assert.equal(piece.castShadow, false, 'nothing is seen yet')
  t = SHADOW_MS
  draw(piece)
  draw(piece)
  assert.deepEqual([piece.castShadow, plain.castShadow, asked], [true, false, 1])
  end()
  assert.equal(asked, 1)
  const again = fade(piece, () => t)
  again()
  assert.equal(piece.castShadow, true)
})
test('what stands in front is mixed in first, from whichever side one looks', () => {
  const at = (z: number, size: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(size, size, 0.02), material)
    o.position.z = z
    return o
  }
  for (const side of [1, -1]) {
    const piece = new THREE.Group()
    const [board, cloth] = [at(0, 2), at(0.02 * side, 1.8)]
    piece.add(board, cloth)
    const camera = new THREE.PerspectiveCamera()
    camera.position.z = 5 * side
    camera.updateMatrixWorld()
    const end = fade(piece, () => 0)
    board.onBeforeRender(gl, new THREE.Scene(), camera, board.geometry, material, null as unknown as THREE.Group)
    assert.ok(cloth.renderOrder < board.renderOrder && cloth.renderOrder > 1)
    end()
    assert.deepEqual([board.renderOrder, cloth.renderOrder], [0, 0])
  }
})
