import type { MetadataRoute } from 'next'
import { person } from '@/lib/content/portfolio'

const APP_BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? person.website

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: APP_BASE_URL, changeFrequency: 'monthly', priority: 1 }]
}
