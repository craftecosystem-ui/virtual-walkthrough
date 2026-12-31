/**
 * <InTurn> sets its children up one after another (utils/turns.ts) instead of all at once. Each has a Suspense of its own: a piece that still
 * waits for its files hides none that stand already. Outside <Rooms/> of the museum all children are there at once.
 */
import { Children, createContext, Suspense, use, useLayoutEffect, useState, type ReactNode } from 'react'
import { Turns, type List } from '../utils/turns'

const Order = createContext<Turns | null>(null)
/** That of the museum on the page: another quality sets the rooms up anew. */
let latest: Turns | null = null

/** Every piece of the rooms has been set up (its files may still be on their way). */
export const roomsMounted = () => !!latest?.done

/** Around everything that is set up in turn. */
export function RoomsInTurn({ children }: { children: ReactNode }) {
  const [turns] = useState(() => new Turns())
  useLayoutEffect(() => {
    latest = turns
    return () => {
      if (latest === turns) latest = null
    }
  }, [turns])
  return (
    <Order.Provider value={turns}>
      <InTurn>{children}</InTurn>
    </Order.Provider>
  )
}

export function InTurn({ children, light }: { children: ReactNode; light?: boolean }) {
  const turns = use(Order)
  const pieces = Children.toArray(children)
  const [shown, setShown] = useState(0)
  // as many as there are at first: what comes later (after a visit in VR, say) comes at once
  const [list] = useState<List>(() => ({ total: pieces.length, light, show: setShown }))
  // after those of the lists within a piece, which have joined by then
  useLayoutEffect(() => {
    if (shown) turns?.stands(list)
  }, [turns, list, shown])
  useLayoutEffect(() => turns?.join(list), [turns, list])
  return pieces.slice(0, turns && shown < list.total ? shown : undefined).map((piece) => (
    <Suspense key={(piece as { key?: string }).key} fallback={null}>
      {piece}
    </Suspense>
  ))
}
