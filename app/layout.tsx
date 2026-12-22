import type { Metadata, Viewport } from 'next'

import type { PropsWithChildren } from 'react'
import { Suspense } from 'react'
import { Link } from '@/components/ui/link'
import { person } from '@/lib/content/portfolio'
import { OptionalFeatures } from '@/lib/features'
import { themes } from '@/lib/styles/colors'
import { fontsVariable } from '@/lib/styles/fonts'
import '@/lib/styles/css/index.css'

const APP_NAME = 'Edward Tran'
const APP_DEFAULT_TITLE = 'Edward Tran, AI Engineer'
const APP_TITLE_TEMPLATE = '%s, Edward Tran'
const APP_DESCRIPTION =
  'Edward Tran is an AI engineer in Vancouver. Lead software engineer at Blue Pearl Mortgage, intern at TinyFish. Projects, experience and a dog you can chat with.'
const APP_BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? person.website

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE_URL),
  applicationName: APP_NAME,
  title: {
    default: APP_DEFAULT_TITLE,
    template: APP_TITLE_TEMPLATE,
  },
  description: APP_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: APP_DEFAULT_TITLE,
  },
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website',
    siteName: APP_NAME,
    title: {
      default: APP_DEFAULT_TITLE,
      template: APP_TITLE_TEMPLATE,
    },
    description: APP_DESCRIPTION,
    url: APP_BASE_URL,
    images: [
      {
        url: '/opengraph-image.jpg',
        width: 1200,
        height: 630,
        alt: APP_DEFAULT_TITLE,
      },
    ],
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: {
      default: APP_DEFAULT_TITLE,
      template: APP_TITLE_TEMPLATE,
    },
    description: APP_DESCRIPTION,
  },
  authors: [{ name: 'Edward Tran' }],
  other: {
    'fb:app_id': process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || '',
  },
}

export const viewport: Viewport = {
  themeColor: themes.dark.primary,
  colorScheme: 'dark',
}

export default function Layout({ children }: PropsWithChildren) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={fontsVariable}
      data-theme="dark"
      suppressHydrationWarning
    >
      <body>
        <Suspense fallback={null}>
          <Link
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-9999 focus:rounded focus:bg-black focus:px-4 focus:py-2 focus:text-white"
          >
            Skip to main content
          </Link>
        </Suspense>
        {children}
        <OptionalFeatures />
      </body>
    </html>
  )
}
