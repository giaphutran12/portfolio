import { existsSync, readdirSync } from 'node:fs'
import bundleAnalyzer from '@next/bundle-analyzer'
import type { NextConfig } from 'next'

const filesIn = (folder: string) =>
  existsSync(`public/${folder}`)
    ? readdirSync(`public/${folder}`).map((name) => `/${folder}/${name}`)
    : []

const CLIPS = ['demos', 'films'].flatMap(filesIn)

const ROUNDED_SVG_NUMBERS = [
  'cleanupNumericValues',
  'convertPathData',
  'convertTransform',
  'cleanupListOfValues',
].map((name) => ({ name, params: { floatPrecision: 1 } }))

const SECURITY_HEADERS = Object.entries({
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "frame-ancestors 'self';",
  'X-Frame-Options': 'SAMEORIGIN',
  'X-XSS-Protection': '1; mode=block',
  'X-DNS-Prefetch-Control': 'on',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}).map(([key, value]) => ({ key, value }))

const nextConfig: NextConfig = {
  env: { PUBLIC_CLIPS: CLIPS.join(',') },
  outputFileTracingExcludes: { '/*': ['public/**'] },
  reactStrictMode: true,
  reactCompiler: true,
  poweredByHeader: false,
  productionBrowserSourceMaps:
    process.env.SOURCE_MAPS === 'true' && typeof Bun === 'undefined',
  typedRoutes: true,
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  turbopack: {
    rules: {
      '*.svg': {
        loaders: [
          {
            loader: '@svgr/webpack',
            options: {
              memo: true,
              dimensions: false,
              svgoConfig: {
                multipass: true,
                plugins: [
                  'removeDimensions',
                  'removeOffCanvasPaths',
                  'reusePaths',
                  'removeElementsByAttr',
                  'removeStyleElement',
                  'removeScriptElement',
                  'prefixIds',
                  'cleanupIds',
                  ...ROUNDED_SVG_NUMBERS,
                ],
              },
            },
          },
        ],
        as: '*.js',
      },
    },
  },
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production'
        ? {
            exclude: ['error', 'warn', 'info'],
          }
        : false,
    reactRemoveProperties: true,
  },
  cacheComponents: true,
  compress: true,
  experimental: {
    taint: true,
    browserDebugInfoInTerminal: true,
    optimizePackageImports: [
      '@react-three/drei',
      '@react-three/fiber',
      'gsap',
      'three',
      'postprocessing',
      '@base-ui/react',
      'lenis',
      'zustand',
      '@sanity/client',
      '@sanity/image-url',
      '@sanity/asset-utils',
      '@portabletext/react',
    ],
  },
  devIndicators: false,
  images: {
    dangerouslyAllowSVG: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'assets.darkroom.engineering',
      },
      {
        protocol: 'https',
        hostname: 'cdn.shopify.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
    ],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    qualities: [90],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  headers: async () => [{ source: '/(.*)', headers: SECURITY_HEADERS }],
  redirects: async () => [
    { source: '/home', destination: '/', permanent: true },
  ],
  rewrites: async () => [{ source: '/', destination: '/home' }],
}

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
})

export default withBundleAnalyzer(nextConfig)
