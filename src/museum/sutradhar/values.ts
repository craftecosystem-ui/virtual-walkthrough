/**
 * Values this museum reads from Sutradhar (`sd_values`), put in place before the scene is imported (content/content.ts).
 * What there is to set, and what of it can be used, is in settings.ts. The server sends them only when SUTRADHAR_VALUES=1
 * (server/sutradhar.ts). What walks and looks reads MUSEUM.visitor at every step; the rest asks `setting` itself.
 */
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { MUSEUM } from '../config/museum'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import { cleanRows, held, hold, setting, stand } from './settings'
import { hideWorks } from './works'
import { dress } from './look'
import { startLang } from '../i18n'

const BUILT_LOOK = MUSEUM.visitor.lookSensitivity

/** Resolves when the language they ask for has its words. */
export function applyValues(values: unknown, exhibition?: string): Promise<unknown> {
  hold(cleanRows(values))
  stand({ exhibition })
  const spoken = startLang()
  dress()
  const v = MUSEUM.visitor as { walkSpeed: number; briskSpeed: number; eyeHeight: number; fov: number; lookSensitivity: number }
  v.walkSpeed = setting('walking', 'speed')
  v.briskSpeed = Math.max(setting('walking', 'run'), v.walkSpeed)
  v.eyeHeight = setting('walking', 'eyes')
  v.fov = setting('walking', 'wide')
  v.lookSensitivity = BUILT_LOOK * setting('walking', 'look')
  hideWorks(held(), { artworks: ARTWORKS, exhibits: EXHIBITS, infographics: INFOGRAPHICS, videos: VIDEOS, objects: SCENE_OBJECTS })
  return spoken
}
