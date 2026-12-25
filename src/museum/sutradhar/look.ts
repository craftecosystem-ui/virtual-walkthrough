/** Colours, corners and letters of the panels as the curators want them. Nothing is added to the page when they set none. */
import { held, setting } from './settings'

const HEADINGS = { plain: "'Inter', var(--font-indic-sans), system-ui, sans-serif", georgia: 'Georgia, var(--font-indic-serif), serif' } as const
const LETTERS = { serif: "'Cormorant Garamond', 'Cormorant', var(--font-indic-serif), serif", georgia: 'Georgia, var(--font-indic-sans), serif' } as const

/** The rules, or nothing. `:root` alone: strong contrast (html.a11y-contrast) goes before it. */
export function rules(): string {
  if (!held().some((r) => r.key.startsWith('look.'))) return ''
  const accent = setting('look', 'accent'), paper = setting('look', 'paper'), ink = setting('look', 'ink')
  const corners = setting('look', 'corners'), headings = setting('look', 'headings'), letters = setting('look', 'letters')
  const of = [
    ...(accent ? [`--accent: ${accent}`] : []),
    ...(paper ? [`--paper: ${paper}`, `--panel: color-mix(in srgb, ${paper} 80%, transparent)`, `--panel-solid: color-mix(in srgb, ${paper} 94%, transparent)`] : []),
    ...(ink ? [`--ink: ${ink}`, `--muted: color-mix(in srgb, ${ink} 74%, transparent)`] : []),
    ...(corners !== 1 ? [`--radius: ${6 * corners}px`, `--radius-sm: ${4 * corners}px`] : []),
    ...(headings !== 'own' ? [`--font-display: ${HEADINGS[headings]}`] : []),
    ...(letters !== 'own' ? [`--font-ui: ${LETTERS[letters]}`] : []),
  ]
  return of.length ? `:root { ${of.join('; ')} }` : ''
}

/** Contrast and colour of the whole picture, as a filter of the browser: at 1 there is none, and it costs nothing. */
export function toned(): string {
  const contrast = setting('quality', 'contrast'), colours = setting('quality', 'colours')
  return [...(contrast !== 1 ? [`contrast(${contrast})`] : []), ...(colours !== 1 ? [`saturate(${colours})`] : [])].join(' ')
}

export function dress() {
  if (typeof document === 'undefined') return
  const tone = toned()
  // three.js marks its canvases so
  const css = [rules(), tone && `canvas[data-engine] { filter: ${tone} }`].filter(Boolean).join('\n'), id = 'sutradhar-look', was = document.getElementById(id)
  if (!css) return was?.remove()
  const el = was ?? document.head.appendChild(Object.assign(document.createElement('style'), { id }))
  el.textContent = css
}
