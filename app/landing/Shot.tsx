'use client'

import { useState } from 'react'

/**
 * A captured museum frame. Missing or failing to load → a neutral block-print panel with the
 * picture's label, never a broken-image icon.
 */
export function Shot({ src, alt, label, className = '', focus }: { src: string | null; alt: string; label: string; className?: string; focus?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`lp-shot ${className}`}>
      {src && !failed ? (
        <img src={src} alt={alt} {...(focus ? { style: { objectPosition: focus } } : {})} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        <span className="lp-shot__ph" role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
          <span>{label}</span>
        </span>
      )}
    </span>
  )
}
