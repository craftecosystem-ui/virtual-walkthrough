'use client'

import { useEffect } from 'react'
import { useT } from '../../src/museum/i18n'

export default function GalleryError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT()
  useEffect(() => {
    void import('../../src/museum/utils/errorReporter').then((m) => m.reportError(error, { extra: { stage: 'route' } })).catch(() => {})
  }, [error])
  return (
    <div className="ui-nogl" role="alert">
      <div className="ui-nogl__inner">
        <div className="ui-kicker">{t('site.kicker')}</div>
        <h1 className="ui-nogl__title">{t('stopped.title')}</h1>
        <p>{t('stopped.text')}</p>
        <p style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => reset()}>
            {t('nogl.again')}
          </button>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => window.location.reload()}>
            {t('update.now')}
          </button>
        </p>
      </div>
    </div>
  )
}
