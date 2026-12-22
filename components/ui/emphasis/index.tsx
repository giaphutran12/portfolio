import { Link } from '@/components/ui/link'
import { parseRichText } from '@/lib/content/rich-text'

interface EmphasisProps {
  text: string
  linkClassName?: string | undefined
}

export function Emphasis({ text, linkClassName }: EmphasisProps) {
  return parseRichText(text).map((part, index) => {
    const key = `${index}-${part.text}`
    if (part.href) {
      return (
        <Link key={key} href={part.href} className={linkClassName}>
          {part.text}
        </Link>
      )
    }
    return part.strong ? (
      <strong key={key}>{part.text}</strong>
    ) : (
      <span key={key}>{part.text}</span>
    )
  })
}
