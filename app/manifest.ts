import type { MetadataRoute } from 'next'
import { themes } from '@/styles/colors'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Edward Tran',
    short_name: 'Edward Tran',
    description: 'AI engineer in Vancouver.',
    start_url: '/',
    display: 'standalone',
    background_color: themes.dark.primary,
    theme_color: themes.dark.primary,
    icons: [
      {
        src: '/icon.png',
        sizes: 'any',
        type: 'image/png',
      },
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/apple-icon.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  }
}
