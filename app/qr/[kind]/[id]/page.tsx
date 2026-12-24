import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { AMENITY_OBJECTS } from '../../../../src/museum/config/amenities'
import { ZONES } from '../../../../src/museum/config/layout'
import { loc, type Lang } from '../../../../src/museum/i18n/core'
import { zoneName } from '../../../../src/museum/i18n/zones'
import { pages } from '../../../../src/museum/i18n/more/pages'
import { spoken } from '../../../../src/museum/i18n/page'
import { deepLinkUrl, isLinkKind, type LinkKind } from '../../../../src/museum/share/deepLink'
import { encodeQR, qrSvgPath } from '../../../../src/museum/share/qr'
import { loadGuideContent } from '../../../guide/guideData'
import { PrintButton } from '../../../guide/PrintButton'
import { PageLang } from '../../../PageLang'
import '../../qr.css'

/**
 * /qr/<kind>/<id> — a printable QR label for physical exhibition cross-linking: the item's
 * title and a QR code for its virtual-museum deep link (/gallery#<kind>=<id>).
 * kind: artwork | object | exhibit | infographic | video | zone.
 */
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ kind: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

const KIND_LABEL = {
  artwork: 'label.work',
  exhibit: 'label.block',
  object: 'label.object',
  infographic: 'label.panel',
  video: 'label.film',
  zone: 'label.space',
} as const satisfies Record<LinkKind, keyof typeof pages>

async function origin(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_SITE_URL
  if (env) return env.replace(/\/+$/, '')
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (/^(localhost|127\.|\[::1\])/.test(host) ? 'http' : 'https')
  return `${proto}://${host}`
}

async function resolve(kindRaw: string, idRaw: string, lang: Lang) {
  if (!isLinkKind(kindRaw)) return null
  const kind = kindRaw
  const id = decodeURIComponent(idRaw)
  if (kind === 'zone') {
    const z = ZONES.find((x) => x.id === id)
    return z ? { kind, id, title: zoneName(z.id, lang) } : null
  }
  const c = await loadGuideContent()
  const list: { id: string; title: string }[] =
    kind === 'artwork' ? c.artworks : kind === 'exhibit' ? c.exhibits : kind === 'object' ? c.objects : kind === 'infographic' ? c.infographics : c.videos
  // amenity fixtures (shop, library, credits) may be missing from an older server content set
  const item = (list ?? []).find((x) => x.id === id) ?? (kind === 'object' ? AMENITY_OBJECTS.find((x) => x.id === id) : undefined)
  return item ? { kind, id, title: loc(item, 'title', lang) ?? item.title } : null
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const s = await spoken(searchParams)
  const p = s.part(pages)
  const { kind, id } = await params
  const it = await resolve(kind, id, s.lang)
  return { title: it ? p('label.of', { title: it.title }) : p('label.none'), robots: { index: false, follow: false } }
}

export default async function QrLabelPage({ params, searchParams }: Props) {
  const s = await spoken(searchParams)
  const p = s.part(pages)
  const { kind, id } = await params
  const it = await resolve(kind, id, s.lang)
  if (!it) notFound()
  const sp = await searchParams
  const size = sp.size === 'large' ? 'large' : 'small'
  const url = deepLinkUrl(it.kind, it.id, await origin())
  const qr = encodeQR(url)
  const n = qr.size + 8
  return (
    <main className={`qr-page qr-page--${size}`} lang={s.tag} dir={s.dir}>
      <PageLang tag={s.tag} dir={s.dir} />
      <div className="qr-tools">
        <PrintButton label={p('label.print')} />
        <a className="qr-tool" href={s.to(`/qr/${it.kind}/${encodeURIComponent(it.id)}?size=${size === 'large' ? 'small' : 'large'}`)}>
          {size === 'large' ? p('label.small') : p('label.large')}
        </a>
        <a className="qr-tool" href={url}>
          {p('label.open')} <span className="ui-onward" aria-hidden="true">→</span>
        </a>
      </div>
      <article className="qr-label" aria-label={p('label.of', { title: it.title })}>
        <svg className="qr-label__code" viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label={p('label.code', { title: it.title })}>
          <rect width={n} height={n} fill="#fff" />
          <path d={qrSvgPath(qr)} fill="#1f1b17" />
        </svg>
        <div className="qr-label__text">
          <div className="qr-label__kicker">{p(KIND_LABEL[it.kind])}</div>
          <h1 className="qr-label__title">{it.title}</h1>
          <p className="qr-label__cta">{p('label.scan')}</p>
          <p className="qr-label__url">{url.replace(/^https?:\/\//, '')}</p>
        </div>
      </article>
    </main>
  )
}
