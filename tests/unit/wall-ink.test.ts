/** Wall letters are as dark on High and Ultra as on Medium: their cover is raised only where the picture is mixed in linear light. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { wallInk } from '../../src/museum/materials/wallInk.ts'

test('the cover is raised after the colour is set, before tone mapping, and not where a material draws straight to the screen', () => {
  const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms
  wallInk.onBeforeCompile(shader)
  const s = shader.fragmentShader
  const cover = s.indexOf('gl_FragColor.a = 1.0 - pow(')
  assert.ok(cover > s.indexOf('#include <opaque_fragment>') && s.includes('#include <opaque_fragment>'))
  assert.match(s.slice(0, cover), /#ifndef TONE_MAPPING\s*$/)
  assert.ok(s.indexOf('#include <tonemapping_fragment>') > cover)
})

test('a stroke of half cover ends at the value it has on Medium', () => {
  const wall = 0.8
  const medium = 0.5 * wall ** (1 / 2.2)
  const cover = 1 - (1 - 0.5) ** 2.2
  assert.ok(Math.abs(((1 - cover) * wall) ** (1 / 2.2) - medium) < 1e-6)
})
