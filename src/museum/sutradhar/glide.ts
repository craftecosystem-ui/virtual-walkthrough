/**
 * What the curators set for a room or an hour comes on softly when the visitor goes there. A value that nobody set is the
 * same number from the first frame to the last, so nothing is added to what the museum was made with.
 */
const PACE = 2.5
export const soft = (now: number, to: number, dt: number) => (Math.abs(to - now) < 1e-3 ? to : now + (to - now) * (1 - Math.exp(-PACE * dt)))

/** A setting read once a frame, for where the visitor is now. The first frame has it at once. */
export function glide(of: () => number): (dt: number) => number {
  let now: number | undefined
  return (dt) => (now = now === undefined ? of() : soft(now, of(), dt))
}
