/** A stop of the walk may have an hour of its own (validateTour is what a save stores). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { TOUR_STOPS } from '../../src/museum/config/tour'
import { validateTour } from '../../src/server/handlers/content'

const stop = (cue?: unknown) => [{ ...(JSON.parse(JSON.stringify(TOUR_STOPS[0])) as object), ...(cue === undefined ? {} : { cue }) }]

it('keeps the hour of a stop, and nothing that is not an hour', () => {
  assert.equal('cue' in validateTour(stop())[0], false)
  assert.deepEqual(validateTour(stop({ time: 'night' }))[0].cue, { time: 'night' })
  assert.equal('cue' in validateTour(stop({}))[0], false)
  assert.throws(() => validateTour(stop({ time: 'noon tea' })))
  assert.throws(() => validateTour(stop('night')))
})
