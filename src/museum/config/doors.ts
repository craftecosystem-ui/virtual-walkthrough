/** The doorways that can be closed (exhibits/ClosedRooms.tsx): only rooms that no other room is reached through alone. */
import { KEY, MUSEUM } from './museum'

/** The middle of a doorway, the direction along its wall, and half its width; `rooms`: any of these being closed shuts it. */
export interface Door { rooms: readonly string[]; x: number; z: number; ux: number; uz: number; half: number }

const T = MUSEUM.walls.exteriorThickness
const W = MUSEUM.wings
const D = W.doors
const alongZ = (rooms: string[], x: number, d: { z: number; width: number }): Door => ({ rooms, x, z: d.z, ux: 0, uz: 1, half: d.width / 2 })
const alongX = (rooms: string[], z: number, d: { x: number; width: number }): Door => ({ rooms, x: d.x, z, ux: 1, uz: 0, half: d.width / 2 })

export const DOORS: readonly Door[] = [
  alongZ(['library'], -KEY.rx - T / 2, D.receptionToLibrary),
  alongZ(['shop'], KEY.rx + T / 2, D.receptionToShop),
  alongZ(['theatre'], W.atrium.minX - T / 2, D.atriumToTheatre),
  alongZ(['workshop'], W.atrium.maxX + T / 2, D.atriumToWorkshop),
  alongX(['theatre', 'gallery-d'], W.theatre.minZ - T / 2, D.theatreToGalleryD),
  alongX(['workshop', 'courtyard'], W.workshop.minZ - T / 2, D.workshopToCourtyard),
  alongZ(['gallery-d'], -KEY.gx - T / 2, D.galleryToGalleryD),
  alongZ(['courtyard'], KEY.gx + T / 2, D.galleryToCourtyard),
]
export const CLOSABLE: readonly string[] = [...new Set(DOORS.flatMap((d) => d.rooms))]
