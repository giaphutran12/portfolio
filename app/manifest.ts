import type { MetadataRoute } from 'next'
import { themes } from '@/lib/styles/colors'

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
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
