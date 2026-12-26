import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { autoBounds, detectInitialTier, gpuClass, rememberAutoTier } from '../../src/museum/config/quality'

const angle = (name: string) => `ANGLE (AMD, ${name} (0x000013C0) Direct3D11 vs_5_0 ps_5_0, D3D11)`

test('a Radeon built into the processor is known as one', () => {
  for (const name of [
    'AMD Radeon(TM) Graphics',
    'AMD Radeon Graphics',
    'AMD Radeon Graphics (radeonsi, renoir, LLVM 17.0.6, DRM 3.57)',
    'AMD Radeon(TM) Vega 8 Graphics',
    'AMD Radeon Vega 11 Graphics',
    'AMD Radeon(TM) RX Vega 10 Graphics',
    'AMD Radeon(TM) R5 Graphics',
    'AMD Radeon R7 Graphics',
    'AMD Radeon(TM) 680M',
    'AMD Radeon 780M Graphics',
    'AMD Radeon(TM) 890M Graphics',
  ])
    for (const n of [name, angle(name)]) assert.equal(gpuClass(n), 'integrated', n)
})

test('a Radeon card of its own is never taken for a built-in one', () => {
  for (const name of [
    'AMD Radeon RX 580 Series',
    'AMD Radeon RX 5700 XT',
    'AMD Radeon RX 6600',
    'AMD Radeon(TM) RX 6600M',
    'AMD Radeon RX 6800 XT',
    'AMD Radeon(TM) RX 7600',
    'AMD Radeon RX 7900 XTX',
    'AMD Radeon RX 9070 XT',
    'AMD Radeon RX Vega 64',
    'AMD Radeon Pro 5500M',
    'AMD Radeon PRO W7900',
  ])
    for (const n of [name, angle(name)]) assert.ok(['discrete', 'flagship'].includes(gpuClass(n)), `${n}: ${gpuClass(n)}`)
})

test('the other chips are judged as before', () => {
  assert.equal(gpuClass('ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'flagship')
  assert.equal(gpuClass('ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'discrete')
  assert.equal(gpuClass('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'integrated')
  assert.equal(gpuClass('Apple M2'), 'discrete')
  assert.equal(gpuClass('Apple GPU'), 'unknown')
  assert.equal(gpuClass('Radeon R9 200 Series, or similar'), 'unknown')
  assert.equal(gpuClass(''), 'unknown')
})

function gaveWay(gaps: Iterable<number>) {
  let now = 0
  let frames: number[] = []
  let rates: number[] = []
  let best = 0
  for (const gap of gaps) {
    now += gap
    frames.push(now)
    const passed = now - frames[0]
    if (passed < 400) continue
    const rate = Math.round((frames.length / passed) * 1000)
    best = Math.max(best, rate)
    rates.push(rate)
    if (rates.length === 6) {
      const [slow] = autoBounds(best)
      if (rates.filter((r) => r < slow).length > 4.5) return true
      rates = []
    }
    frames = []
  }
  return false
}
const steady = (rate: number, seconds: number) => Array.from({ length: Math.round(rate * seconds) }, () => 1000 / rate)

test('Auto gives way on a chip that is slow all the time', () => {
  for (const rate of [6, 10, 12, 15, 18]) assert.ok(gaveWay(steady(rate, 20)), String(rate))
  assert.ok(gaveWay([...steady(60, 10), ...steady(25, 10)]))
})

test('Auto does not give way in a browser held at thirty, nor on a quick chip', () => {
  for (const rate of [30, 48, 60, 120, 144]) assert.ok(!gaveWay(steady(rate, 60)), String(rate))
  assert.ok(!gaveWay(steady(30, 60).map((gap, i) => gap + (i % 2 ? 6 : -6))))
})

test('Auto does not give way when the tab comes back from the background', () => {
  for (const rate of [30, 60]) {
    const visits = Array.from({ length: 8 }, (_, i) => [...steady(rate, 5), 1000 * 60 * (i + 1)]).flat()
    assert.ok(!gaveWay(visits), String(rate))
  }
})

test('a built-in Radeon starts on Medium from the first visit, and one that was too slow for it starts lower the next time', () => {
  const g = globalThis as unknown as Record<string, unknown>
  const kept = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const saved = new Map<string, string>()
  const chip = { getExtension: (n: string) => (n === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 1 } : null), getParameter: () => 'ANGLE (AMD, AMD Radeon(TM) Graphics (0x000013C0) Direct3D11 vs_5_0 ps_5_0, D3D11)' }
  g.window = { matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 } }
  g.document = { createElement: () => ({ getContext: () => chip }) }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) } })
  try {
    assert.equal(detectInitialTier(), 'medium')
    rememberAutoTier('high')
    assert.equal(detectInitialTier(), 'medium')
    rememberAutoTier('low')
    assert.equal(detectInitialTier(), 'low')
  } finally {
    delete g.window
    delete g.document
    if (kept) Object.defineProperty(globalThis, 'localStorage', kept)
    else delete g.localStorage
  }
})

test('Auto never changes the level during a visit', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /onDecline=/)
  assert.doesNotMatch(app, /setTier\(|setQuality\(/)
})
