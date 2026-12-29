import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@fontsource/cormorant-garamond/300.css'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/400-italic.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '../src/styles.css'
import '../src/museum/a11y/a11y.css'
import '../src/museum/ui/pointers.css'
import '../src/museum/i18n/fonts.css'
import '../src/museum/ui/rtl.css'
import { en } from '../src/museum/i18n/en'
import { home } from '../src/museum/i18n/more/home'
import { pages } from '../src/museum/i18n/more/pages'
import { ServiceWorkerRegistration } from '../src/museum/pwa/ServiceWorkerRegistration'
import { linkCard } from './linkCard'

/** In English; the pages that know their visitor's language say it themselves (generateMetadata). */
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: `${en['site.name']} — ${pages['page.gallery']}`,
  description: home['home.about'],
  icons: { icon: '/favicon.svg', apple: '/brand/icon-512.png' },
  manifest: '/manifest.webmanifest',
  ...linkCard(),
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#efe9df',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}
