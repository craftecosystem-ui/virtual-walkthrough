/** Time-of-day presets for the HUD control (the lighting reads `store.timeOfDay`). */
import { useEffect } from 'react'
import { useMuseum, type TimeOfDay } from '../state/store'
import { offered } from '../sutradhar/hours'

/** Their names are `time.<value>`, what they mean `time.<value>Note` in i18n/en.ts. */
export const TIME_OPTIONS: { value: TimeOfDay }[] = [{ value: 'morning' }, { value: 'midday' }, { value: 'golden' }, { value: 'dusk' }, { value: 'night' }]

const KEY = 'museum.timeOfDay'
const isTime = (v: unknown): v is TimeOfDay => TIME_OPTIONS.some((o) => o.value === v)

/** The named moments the curators offer, in the order of the day. */
export const hoursOffered = () => offered(TIME_OPTIONS)

/** T shortcut: morning → midday → golden hour → dusk → night → morning. */
export function cycleTimeOfDay() {
  const s = useMuseum.getState(), hours = hoursOffered()
  if (!hours.length) return
  const i = hours.findIndex((o) => o.value === s.timeOfDay)
  s.setTimeOfDay(hours[(i + 1) % hours.length].value)
}

/** Restore the visitor's last choice on load and remember changes. */
export function useTimeOfDayPersistence() {
  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY)
      if (isTime(stored) && hoursOffered().some((o) => o.value === stored) && stored !== useMuseum.getState().timeOfDay) useMuseum.getState().setTimeOfDay(stored)
    } catch {
      /* storage unavailable */
    }
    return useMuseum.subscribe((s, prev) => {
      if (s.timeOfDay === prev.timeOfDay) return
      try {
        localStorage.setItem(KEY, s.timeOfDay)
      } catch {
        /* ignore */
      }
    })
  }, [])
}
