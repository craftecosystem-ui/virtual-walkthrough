/**
 * The picture keeps its size: the resolution rule (config/quality.ts).
 *
 * npm test
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { QUALITY_ORDER, QUALITY_PRESETS, resolutionRange } from '../../src/museum/config/quality'

describe('resolution', () => {
  it('never falls below one picture pixel per page pixel from Medium up', () => {
    for (const tier of QUALITY_ORDER.slice(1))
      for (const device of [1, 1.25, 1.5, 2, 3]) {
        const { full, low } = resolutionRange(QUALITY_PRESETS[tier].dpr, device)
        assert.ok(low >= 1 && full >= low, `${tier} at ${device}`)
      }
  })
  it('is the screen’s own size up to the cap of the tier', () => {
    assert.equal(resolutionRange([1, 1.25], 1.25).full, 1.25)
    assert.equal(resolutionRange([1, 1.5], 3).full, 1.5)
    assert.deepEqual(resolutionRange([0.75, 1], 2), { full: 1, low: 0.75 })
  })
})
