import type { MetadataRoute } from 'next'
import { OFFICE } from '@/museum/office'

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/qr/', ...(OFFICE ? [OFFICE] : [])] }],
    sitemap: `${SITE}/sitemap.xml`,
  }
}
