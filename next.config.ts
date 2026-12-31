import fs from 'node:fs'
import type { NextConfig } from 'next'

/**
 * Sutradhar, the museums' common office, under /sutradhar of this site when SUTRADHAR_URL names its deployment: https://<host> and
 * nothing behind it. Read when the site is built. Without it nothing here changes and /sutradhar does not exist.
 */
const office = process.env.SUTRADHAR_URL || null
if (office && !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/.test(office)) throw new Error('SUTRADHAR_URL must be https://<host>, with nothing behind it.')

/** Where this build's large files lie in the museums' store, if they do (scripts/deploy/files.mjs, src/museum/utils/store.ts). */
const files = fs.existsSync('files.json') ? (JSON.parse(fs.readFileSync('files.json', 'utf8')) as { at: string }).at : null

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // What the pages know of it: that it is there, not where (src/museum/office.ts).
  ...(office || files ? { env: { ...(office ? { NEXT_PUBLIC_SUTRADHAR_HERE: '1' } : {}), ...(files ? { NEXT_PUBLIC_FILES: files } : {}) } } : {}),
  // The floating dev badge overlaps the museum minimap.
  devIndicators: false,
  // three's example modules ship untranspiled ESM.
  transpilePackages: ['three'],
  // Large GLB/video/image assets are served from /public (or S3 in production).
  images: { unoptimized: true },
  // Media uploads through route handlers (local mode); production uses presigned S3 uploads.
  experimental: {
    serverActions: { bodySizeLimit: '500mb' },
  },
  // Server-only packages that must not be bundled.
  serverExternalPackages: ['pg'],
  // Deep-zoom pyramids (thousands of tiles) live on the media CDN, not in the deployment
  // (Vercel caps uploads per deploy). Local dev serves public/deepzoom first when present;
  // otherwise /deepzoom/* is proxied, which keeps it same-origin for OpenSeadragon.
  // /sutradhar by itself has its own line: on Vercel an empty :path* becomes "/sutradhar/", which Sutradhar sends back without its
  // slash, and so for ever.
  async rewrites() {
    const origin = process.env.DEEPZOOM_ORIGIN ?? 'https://d3rtt6mxyznwx8.cloudfront.net'
    return { beforeFiles: office ? [{ source: '/sutradhar', destination: `${office}/sutradhar` }, { source: '/sutradhar/:path+', destination: `${office}/sutradhar/:path+` }] : [], afterFiles: [], fallback: [{ source: '/deepzoom/:path*', destination: `${origin}/deepzoom/:path*` }] }
  },
  async headers() {
    const security = [
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
      // AR/VR need xr-spatial-tracking; camera stays self-only for WebXR AR passthrough.
      { key: 'Permissions-Policy', value: 'xr-spatial-tracking=(self), camera=(self), microphone=(), geolocation=()' },
    ]
    // Sutradhar may frame the gallery (and nothing else) when its exact address is named at build time: src/museum/sutradhar/switches.ts
    const viewer = process.env.NEXT_PUBLIC_SUTRADHAR_ORIGIN ?? ''
    const framed = /^(https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?|http:\/\/localhost(:\d+)?)$/.test(viewer)
    const immutable = [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }]
    return [
      // Sutradhar sends its own, which are stricter: this site's must not take their place
      { source: office ? '/((?!sutradhar(?:/|$)).*)' : '/:path*', headers: security },
      { source: '/admin/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] },
      // browsers that know frame-ancestors do not look at X-Frame-Options
      ...(framed ? [{ source: '/gallery/:path*', headers: [{ key: 'Content-Security-Policy', value: `frame-ancestors 'self' ${viewer}` }] }] : []),
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/' }] },
      { source: '/deepzoom/:path*', headers: immutable },
      { source: '/models/:path*', headers: immutable },
      { source: '/videos/:path*', headers: immutable },
      { source: '/artworks/:path*', headers: immutable },
    ]
  },
}

export default nextConfig
