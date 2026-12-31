/**
 * One quiet line while works still come: of the room that keeps a jump or a walk waiting (navigation/whole.ts), with the choice to go in at
 * once; or, for who made that choice, of the room they stand in: an empty case or a bare wall, and nothing in a work's place.
 */
import { useEffect, useState } from 'react'
import { zoneAt, type ZoneId } from '../config/layout'
import { numberIn, useLang, useT } from '../i18n'
import { zoneName } from '../i18n/content'
import { comingTo, goInNow, held, look, LOOK_MS } from '../navigation/whole'
import { useMuseum } from '../state/store'
import { visitor } from '../state/visitor'
import { missingIn } from '../utils/order'
import { store as files } from '../utils/store'

const NOTHING = { room: '', n: 0, first: 0, held: false }

export function StillComing() {
  const inside = useMuseum((s) => s.phase === 'entered')
  const [now, setNow] = useState(NOTHING)
  const t = useT()
  const lang = useLang()
  useEffect(() => {
    if (!inside) return
    let seen = ''
    let since = 0
    const id = window.setInterval(() => {
      look()
      const waits = !!held.room
      const room = held.room ?? zoneAt(visitor.x, visitor.z)?.id ?? ''
      const n = held.room ? Math.max(1, comingTo(held.room)) : missingIn(room)
      if (!n || seen !== room) {
        // the room one has walked into comes before what other rooms asked for
        if (n && !waits) files.makeRoom()
        since = performance.now()
      }
      seen = n ? room : ''
      // not for what is here within a moment
      const shown = n && performance.now() - since >= 2 * LOOK_MS ? n : 0
      setNow((was) => {
        if (!shown) return was.n ? NOTHING : was
        const same = was.n > 0 && was.room === room && was.held === waits
        return same && was.n === shown ? was : { room, n: shown, first: same ? was.first : shown, held: waits }
      })
    }, LOOK_MS)
    return () => window.clearInterval(id)
  }, [inside])
  if (!inside || !now.n) return null
  const line = (n: number) => `${now.held ? `${zoneName(now.room as ZoneId, lang)} · ` : ''}${t('rooms.coming', { n: numberIn(lang, n) })}`
  return (
    <div className={`ui-coming ui-panel${now.held ? ' is-held' : ''}`}>
      <span className="ui-coming__line" aria-hidden="true">
        {line(now.n)}
      </span>
      {/* said once for a room, not at every step */}
      <span className="ui-sr-live" role="status">
        {line(now.first)}
      </span>
      {now.held && (
        <button type="button" className="ui-btn ui-btn--ghost ui-coming__go" onClick={goInNow}>
          {t('entry.skipDownload')}
        </button>
      )}
    </div>
  )
}
