/** The walls that stop the eye (navigation/openView.ts): all that stand on the floor, but for the glass. */
import { WALLS } from '../config/layout'
import type { Blocker } from './openView'

export const BLOCKERS: readonly Blocker[] = WALLS.filter((w) => w.kind !== 'glazing' && w.min[1] <= 0).map((w) => ({ minX: w.min[0], maxX: w.max[0], minZ: w.min[2], maxZ: w.max[2], top: w.max[1] }))
