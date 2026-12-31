import { store as files } from '../utils/store'

/** What the opening screen and the scene tell each other while the museum is made ready. */
export const preparation = {
  /** Counts what Precompile.tsx has made ready, so that the opening screen knows that something still moves. */
  steps: 0,
  /** The visitor goes in without waiting for the farther rooms: only what is seen from the first place is waited for. */
  early: false,
  /** The door is about to open while files of farther rooms still come: each piece is made ready by itself from now on (FadeIn.tsx). */
  standing: false,
}
/** The door waits for what is seen from the first place alone: on a slow line, and for who does not want to wait. */
export const firstRoomOnly = () => preparation.early || files.slow
/** Who pressed "Enter without waiting" has said so already: once the first place stands they go in without a second press. */
export const goesIn = (phase: string, autostart = false) => phase === 'ready' && (preparation.early || autostart)
