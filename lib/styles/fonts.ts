import localFont from 'next/font/local'

const mono = localFont({
  src: [
    {
      path: '../../public/fonts/ServerMono/ServerMono-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--next-font-mono',
  preload: false,
  adjustFontFallback: 'Arial',
  fallback: [
    'ui-monospace',
    'SFMono-Regular',
    'Consolas',
    'Liberation Mono',
    'Menlo',
    'monospace',
  ],
})

const display = localFont({
  src: '../../public/fonts/CormorantGaramond/CormorantGaramond-latin-vietnamese-wght300-400.woff2',
  weight: '300 400',
  style: 'normal',
  display: 'swap',
  variable: '--next-font-display',
  preload: true,
  adjustFontFallback: 'Times New Roman',
})

const body = localFont({
  src: '../../public/fonts/Syne/Syne-latin-wght400-600.woff2',
  weight: '400 600',
  style: 'normal',
  display: 'swap',
  variable: '--next-font-body',
  preload: true,
  adjustFontFallback: 'Arial',
})

const katakana = localFont({
  src: '../../public/fonts/ShipporiMincho/ShipporiMincho-katakana.woff2',
  display: 'swap',
  variable: '--next-font-katakana',
  preload: false,
  adjustFontFallback: false,
})

const fonts = [mono, display, body, katakana]
const fontsVariable = fonts.map((font) => font.variable).join(' ')

export { fontsVariable }
