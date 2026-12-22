export interface TextPart {
  text: string
  strong?: true
  href?: string
}

const MARKUP = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/g

export function parseRichText(source: string): TextPart[] {
  const parts: TextPart[] = []
  let cursor = 0

  for (const match of source.matchAll(MARKUP)) {
    if (match.index > cursor) {
      parts.push({ text: source.slice(cursor, match.index) })
    }
    const [whole, strong, label, href] = match
    if (strong) parts.push({ text: strong, strong: true })
    else if (label && href) parts.push({ text: label, href })
    cursor = match.index + whole.length
  }

  if (cursor < source.length) parts.push({ text: source.slice(cursor) })
  return parts
}

export function toPlainText(source: string): string {
  return parseRichText(source)
    .map((part) => part.text)
    .join('')
}
