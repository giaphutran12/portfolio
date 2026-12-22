import type { MetadataRoute } from 'next'
import { person } from '@/lib/content/portfolio'

const APP_BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? person.website

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/studio/', '/api/draft-mode/'],
    },
    sitemap: new URL('/sitemap.xml', APP_BASE_URL).href,
  }
}
