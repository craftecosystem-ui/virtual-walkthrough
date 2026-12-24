'use client'

/** Said when a newer museum has arrived while this one was open. */
import { bcp47, languageOf, useLang, useT } from '../i18n'
import '../amenities/amenities.css'

export default function UpdateToast({ onNow, onLater }: { onNow: () => void; onLater: () => void }) {
  const t = useT()
  const lang = useLang()
  return (
    <div className="ui-sw-toast" role="status" lang={bcp47(lang)} dir={languageOf(lang).dir}>
      <span>{t('update.here')}</span>
      <button type="button" className="ui-btn" onClick={onNow}>
        {t('update.now')}
      </button>
      <button type="button" className="ui-btn ui-btn--ghost" onClick={onLater}>
        {t('update.later')}
      </button>
    </div>
  )
}
