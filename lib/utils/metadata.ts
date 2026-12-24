import type { Metadata } from 'next'

interface GenerateMetadataOptions {
  title?: string
  description?: string
  keywords?: string[]
  image?: {
    url?: string
    width?: number
    height?: number
    alt?: string
  }
  url?: string
  siteName?: string
  noIndex?: boolean
  type?: 'website' | 'article'
  publishedTime?: string
  modifiedTime?: string
  authors?: string[]
}

const APP_BASE_URL =
  process.env.NEXT_PUBLIC_BASE_URL ?? 'https://localhost:3000'
const DEFAULT_SITE_NAME = 'Satūs'

const shareImageOf = ({
  image,
  title,
  siteName = DEFAULT_SITE_NAME,
}: GenerateMetadataOptions) => ({
  url: image?.url || '/opengraph-image.jpg',
  width: image?.width || 1200,
  height: image?.height || 630,
  alt: image?.alt || title || siteName,
})

export function generatePageMetadata(
  options: GenerateMetadataOptions
): Metadata {
  const {
    title,
    description,
    keywords,
    url,
    siteName = DEFAULT_SITE_NAME,
    noIndex = false,
    type = 'website',
    publishedTime,
    modifiedTime,
    authors,
  } = options
  const images = [shareImageOf(options)]

  return {
    metadataBase: new URL(APP_BASE_URL),
    title,
    description,
    keywords,
    alternates: { canonical: url || '/' },
    openGraph: {
      title,
      description,
      url: url ? `${APP_BASE_URL}${url}` : APP_BASE_URL,
      siteName,
      locale: 'en_US',
      type,
      images,
      ...(publishedTime && { publishedTime }),
      ...(modifiedTime && { modifiedTime }),
      ...(authors && { authors }),
    },
    twitter: { card: 'summary_large_image', title, description, images },
    other: { 'fb:app_id': process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || '' },
    ...(noIndex && { robots: { index: false, follow: false } }),
  }
}

interface SanitySeo {
  title?: string
  description?: string
  keywords?: string[]
  image?: { asset?: { url?: string } }
  noIndex?: boolean
}

interface SanityMetadataOptions {
  document: {
    title?: string
    metadata?: SanitySeo
    _updatedAt?: string
    publishedAt?: string
  }
  url?: string
  type?: 'website' | 'article'
}

const optionsFromSeo = ({
  description,
  keywords,
  image,
  noIndex,
}: SanitySeo): GenerateMetadataOptions => ({
  ...(description && { description }),
  ...(keywords && { keywords }),
  ...(image?.asset?.url && { image: { url: image.asset.url } }),
  ...(noIndex !== undefined && { noIndex }),
})

export function generateSanityMetadata({
  document,
  url,
  type = 'website',
}: SanityMetadataOptions): Metadata {
  const { metadata, publishedAt, _updatedAt } = document
  const title = metadata?.title || document.title
  const page = { ...(title && { title }), ...(url && { url }), type }
  if (!metadata) return generatePageMetadata(page)

  return generatePageMetadata({
    ...page,
    ...optionsFromSeo(metadata),
    ...(publishedAt && { publishedTime: publishedAt }),
    ...(_updatedAt && { modifiedTime: _updatedAt }),
  })
}
