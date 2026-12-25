/**
 * Values this museum reads from Sutradhar (`sd_values`), put in place before the scene is imported (content/content.ts).
 * What there is to set, and what of it can be used, is in settings.ts. The server sends them only when SUTRADHAR_VALUES=1
 * (server/sutradhar.ts). What walks and looks reads MUSEUM.visitor at every step; the rest asks `setting` itself.
 */
import { MUSEUM } from '../config/museum'
import { cleanValues, hold, setting, SETTINGS } from './settings'

const BUILT_LOOK = MUSEUM.visitor.lookSensitivity

export function applyValues(values: unknown) {
  hold(values && typeof values === 'object' ? cleanValues(values as Record<string, unknown>) : undefined)
  const v = MUSEUM.visitor as { walkSpeed: number; briskSpeed: number; eyeHeight: number; fov: number; lookSensitivity: number }
  v.walkSpeed = setting('walking', 'speed')
  v.briskSpeed = Math.max(setting('walking', 'run'), v.walkSpeed)
  v.eyeHeight = setting('walking', 'eyes')
  v.fov = setting('walking', 'wide')
  v.lookSensitivity = BUILT_LOOK * setting('walking', 'look')
}
export { cleanValues, SETTINGS }
