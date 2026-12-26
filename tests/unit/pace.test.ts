import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MUSEUM } from '../../src/museum/config/museum'
import { ZONES } from '../../src/museum/config/layout'
import { resolveCircle, segmentBlocked } from '../../src/museum/navigation/collision'
import { inSteps, MOST_S, STEP_S } from '../../src/museum/navigation/pace'

const V = MUSEUM.visitor

function pace(rate: number, seconds: number) {
  let v = 0
  let way = 0
  for (let i = 0; i < Math.round(rate * seconds); i++)
    inSteps(1 / rate, (dt) => {
      v += (V.walkSpeed - v) * (1 - Math.exp(-V.acceleration * dt))
      way += v * dt
    })
  return way / seconds
}

test('one walks as fast at ten pictures a second as at sixty', () => {
  const full = pace(60, 20)
  assert.ok(Math.abs(full - V.walkSpeed) < 0.02, String(full))
  for (const rate of [5, 10, 15, 30]) assert.ok(Math.abs(pace(rate, 20) - full) < 0.01, `${rate}: ${pace(rate, 20)}`)
})

test('no step is longer than before, and the steps add up to the time that passed', () => {
  for (const passed of [0, 0.004, 1 / 60, 0.05, 0.0501, 0.1, 0.24]) {
    const steps: number[] = []
    inSteps(passed, (dt) => steps.push(dt))
    assert.ok(steps.length >= 1)
    assert.ok(steps.every((dt) => dt <= STEP_S + 1e-6), String(steps))
    assert.ok(Math.abs(steps.reduce((a, b) => a + b, 0) - passed) < 1e-9)
  }
})

test('after a long pause one goes on from where one stood', () => {
  let all = 0
  inSteps(90, (dt) => (all += dt))
  assert.ok(Math.abs(all - MOST_S) < 1e-9)
  assert.ok(all * V.briskSpeed < 0.7)
})

test('walls hold at every rate of pictures, also when walking briskly', () => {
  const at = { x: 0, z: 0 }
  for (const rate of [4, 15])
    for (const { id, spawn } of ZONES)
      for (let turn = 0; turn < 8; turn++) {
        const x = Math.sin((turn * Math.PI) / 4) * V.briskSpeed
        const z = Math.cos((turn * Math.PI) / 4) * V.briskSpeed
        resolveCircle(spawn.x, spawn.z, V.collisionRadius, at)
        if (segmentBlocked(at.x, at.z, at.x, at.z)) break
        for (let i = 0; i < rate * 4; i++)
          inSteps(1 / rate, (dt) => {
            const from = { ...at }
            resolveCircle(from.x + x * dt, from.z + z * dt, V.collisionRadius, at)
            assert.ok(!segmentBlocked(from.x, from.z, at.x, at.z), `${id}, direction ${turn}, ${rate} a second: through a wall at ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`)
          })
      }
})
