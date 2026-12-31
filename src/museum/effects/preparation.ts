/** What the opening screen and the scene tell each other while the museum is made ready. */
export const preparation = {
  /** Counts what Precompile.tsx has made ready, so that the opening screen knows that something still moves. */
  steps: 0,
  /** The visitor goes in without waiting for the farther rooms: only what is seen from the first place is waited for. */
  early: false,
}
