import {
  PortableText,
  type PortableTextBlock,
  type PortableTextComponents,
} from '@portabletext/react'
import type { ReactNode } from 'react'
import { Link } from '@/components/ui/link'
import { SanityImage } from '@/components/ui/sanity-image'

interface LinkFieldData {
  type: 'external' | 'internal' | 'url'
  url?: string
  blank?: boolean
  label?: string
}

function urlOf(link: LinkFieldData | undefined) {
  const hasOwnUrl = link?.type === 'external' || link?.type === 'internal'
  return (hasOwnUrl && link?.url) || '#'
}

interface RichLinkProps {
  children: ReactNode
  value?: LinkFieldData | undefined
}

function RichLink({ children, value }: RichLinkProps) {
  const opensNewTab = value?.type === 'url' && value.blank

  return (
    <Link
      href={urlOf(value)}
      target={opensNewTab ? '_blank' : undefined}
      rel={opensNewTab ? 'noopener noreferrer' : undefined}
      data-sanity-edit-target
    >
      {children}
    </Link>
  )
}

const RICH_TEXT: PortableTextComponents = {
  types: {
    image: ({ value }) => <SanityImage image={value} maxWidth={1920} />,
  },
  marks: {
    link: ({ children, value }) => (
      <RichLink value={value}>{children}</RichLink>
    ),
  },
  block: {
    h1: ({ children }) => <h1 className="h1">{children}</h1>,
    h2: ({ children }) => <h2 className="h2">{children}</h2>,
    h3: ({ children }) => <h3 className="h3">{children}</h3>,
    h4: ({ children }) => <h4 className="h4">{children}</h4>,
    h5: ({ children }) => <h5 className="h5">{children}</h5>,
    h6: ({ children }) => <h6 className="h6">{children}</h6>,
    normal: ({ children }) => <p className="p">{children}</p>,
  },
}

interface RichTextProps {
  content: PortableTextBlock[]
}

export function RichText({ content }: RichTextProps) {
  if (!content) return null

  return <PortableText value={content} components={RICH_TEXT} />
}
