export const STEP_S = 0.05
export const MOST_S = 0.25

export function inSteps(passed: number, step: (dt: number) => void) {
  const all = Math.min(Math.max(passed, 0), MOST_S)
  const n = Math.max(1, Math.ceil(all / STEP_S - 1e-6))
  for (let i = 0; i < n; i++) step(all / n)
}
