/** What the pointer over the view shows (pointers.css): written only when it changes, never per frame. */
export type Sign = 'walk' | 'open' | 'act'
let now: Sign | null = null
/** What a click where the pointer is would do; null: nothing. */
export function pointAt(sign: Sign | null) {
  if (sign === now) return
  now = sign
  if (sign) document.body.dataset.sign = sign
  else delete document.body.dataset.sign
}
let turning = false
/** While the view is turned by hand. */
export function turnView(on: boolean) {
  if (on === turning) return
  turning = on
  if (on) document.body.dataset.turning = ''
  else delete document.body.dataset.turning
}
