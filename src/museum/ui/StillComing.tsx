/**
 * One quiet line while files of the room one stands in are still on their way: who went in without waiting, or whose line is slow, finds an
 * empty case or a bare wall there, and nothing is put in a work's place (models/SceneObjects.tsx).
 */
import { useEffect, useState } from 'react'
import { zoneAt } from '../config/layout'
import { numberIn, useLang, useT } from '../i18n'
import { useMuseum } from '../state/store'
import { visitor } from '../state/visitor'
import { missingIn } from '../utils/order'
import { store as files } from '../utils/store'

const LOOK_MS = 500

export function StillComing() {
  const inside = useMuseum((s) => s.phase === 'entered')
  const [now, setNow] = useState({ room: '', n: 0, first: 0 })
  const t = useT()
  const lang = useLang()
  useEffect(() => {
    if (!inside) return
    let seen = ''
    const id = window.setInterval(() => {
      const room = zoneAt(visitor.x, visitor.z)?.id ?? ''
      const n = missingIn(room)
      // the room one has walked into comes before what other rooms asked for
      if (n) files.makeRoom()
      // not for what is here within a moment
      const shown = n && seen === room ? n : 0
      seen = n ? room : ''
      setNow((was) => (was.n === shown && (was.room === room || !shown) ? was : { room, n: shown, first: shown && was.n && was.room === room ? was.first : shown }))
    }, LOOK_MS)
    return () => window.clearInterval(id)
  }, [inside])
  if (!inside || !now.n) return null
  const line = (n: number) => t('rooms.coming', { n: numberIn(lang, n) })
  return (
    <div className="ui-coming ui-panel">
      <span aria-hidden="true">{line(now.n)}</span>
      {/* said once for a room, not at every step */}
      <span className="ui-sr-live" role="status">
        {line(now.first)}
      </span>
    </div>
  )
}
