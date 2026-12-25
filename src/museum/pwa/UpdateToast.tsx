'use client'

/** Said when a newer museum has arrived while this one was open. */
import { useState } from 'react'
import { bcp47, languageOf, useLang, useT } from '../i18n'
import '../amenities/amenities.css'

export default function UpdateToast({ onNow, onLater }: { onNow: () => void; onLater: () => void }) {
  const t = useT()
  const lang = useLang()
  const [busy, setBusy] = useState(false)
  return (
    <div className="ui-sw-toast" role="status" lang={bcp47(lang)} dir={languageOf(lang).dir}>
      <span>{t('update.here')}</span>
      <button
        type="button"
        className="ui-btn"
        disabled={busy}
        aria-busy={busy}
        onClick={() => {
          setBusy(true)
          setTimeout(onNow, 100) // a leaving page is not drawn any more: first the answer, then the way
        }}
      >
        {t(busy ? 'auth.busy' : 'update.now')}
      </button>
      <button type="button" className="ui-btn ui-btn--ghost" disabled={busy} onClick={onLater}>
        {t('update.later')}
      </button>
    </div>
  )
}
