'use client'

import type { ReactNode } from 'react'
import { Link } from '@/components/ui/link'
import s from './ai-assistant.module.css'

type Block =
  | { type: 'paragraph'; content: string }
  | { type: 'list'; items: string[]; ordered: boolean }
  | { type: 'code'; content: string }

interface Taken {
  block: Block
  next: number
}

const FENCE = '```'
const ORDERED_LIST_PATTERN = /^\d+\.\s+/
const UNORDERED_LIST_PATTERN = /^[-*]\s+/
const INLINE_PATTERN =
  /\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|\*\*([^*]+)\*\*|__([^_\n]+)__|`([^`]+)`|\*([^*\n]+)\*|_([^_\n]+)_/g

const isBlank = (line: string) => !line.trim()
const isFence = (line: string) => line.startsWith(FENCE)
const isOrdered = (line: string) => ORDERED_LIST_PATTERN.test(line)
const isListItem = (line: string) =>
  isOrdered(line) || UNORDERED_LIST_PATTERN.test(line)
const isText = (line: string) =>
  !(isBlank(line) || isFence(line) || isListItem(line))

function takeWhile(
  lines: readonly string[],
  from: number,
  belongs: (line: string) => boolean
): string[] {
  const end = lines.findIndex((line, i) => i >= from && !belongs(line))
  return lines.slice(from, end === -1 ? undefined : end)
}

function takeCode(lines: readonly string[], fence: number): Taken {
  const code = takeWhile(lines, fence + 1, (line) => !isFence(line))
  return {
    block: { type: 'code', content: code.join('\n') },
    next: fence + code.length + 2,
  }
}

function takeList(lines: readonly string[], from: number): Taken {
  const ordered = isOrdered(lines[from] ?? '')
  const bullet = ordered ? ORDERED_LIST_PATTERN : UNORDERED_LIST_PATTERN
  const found = takeWhile(lines, from, (line) => bullet.test(line))
  const items = found.map((line) => line.replace(bullet, ''))
  return { block: { type: 'list', items, ordered }, next: from + items.length }
}

function takeParagraph(lines: readonly string[], from: number): Taken {
  const text = takeWhile(lines, from, isText)
  return {
    block: { type: 'paragraph', content: text.join('\n') },
    next: from + text.length,
  }
}

function takeBlock(lines: readonly string[], from: number): Taken {
  const line = lines[from] ?? ''
  if (isFence(line)) return takeCode(lines, from)
  if (isListItem(line)) return takeList(lines, from)
  return takeParagraph(lines, from)
}

function parseBlocks(content: string): Block[] {
  const lines = content.replace(/\r\n/g, '\n').trim().split('\n')
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    if (isBlank(lines[i] ?? '')) {
      i += 1
      continue
    }
    const { block, next } = takeBlock(lines, i)
    blocks.push(block)
    i = next
  }
  return blocks
}

function MarkedText({ match }: { match: RegExpExecArray }) {
  const [, label, href, stars, lines, code, star, line] = match
  const strong = stars ?? lines
  const emphasis = star ?? line
  if (label && href) {
    return (
      <Link
        href={href}
        target="_blank"
        rel="noreferrer"
        className={s.messageLink}
      >
        {renderInline(label)}
      </Link>
    )
  }
  if (strong) {
    return <strong className={s.messageStrong}>{renderInline(strong)}</strong>
  }
  if (code) return <code className={s.inlineCode}>{code}</code>
  if (!emphasis) return null
  return <em className={s.messageEmphasis}>{renderInline(emphasis)}</em>
}

function renderInline(content: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let cursor = 0
  for (const match of content.matchAll(INLINE_PATTERN)) {
    if (match.index > cursor) nodes.push(content.slice(cursor, match.index))
    nodes.push(<MarkedText key={match.index} match={match} />)
    cursor = match.index + match[0].length
  }
  if (cursor < content.length) nodes.push(content.slice(cursor))
  return nodes
}

function withKeys<T>(things: readonly T[], nameOf: (thing: T) => string) {
  const seen = new Map<string, number>()
  return things.map((thing) => {
    const name = nameOf(thing)
    const count = seen.get(name) ?? 0
    seen.set(name, count + 1)
    return { key: `${name}-${count}`, thing }
  })
}

const asItIs = (text: string) => text

function MessageList({
  items,
  ordered,
}: {
  items: string[]
  ordered: boolean
}) {
  const ListTag = ordered ? 'ol' : 'ul'
  return (
    <ListTag className={s.messageList}>
      {withKeys(items, asItIs).map(({ key, thing: text }) => (
        <li key={key}>{renderInline(text)}</li>
      ))}
    </ListTag>
  )
}

function MessageParagraph({ content }: { content: string }) {
  return (
    <p className={s.messageParagraph}>
      {withKeys(content.split('\n'), asItIs).map(
        ({ key, thing: line }, index) => (
          <span key={key}>
            {index > 0 && <br />}
            {renderInline(line)}
          </span>
        )
      )}
    </p>
  )
}

function MessageBlock({ block }: { block: Block }) {
  if (block.type === 'list') return <MessageList {...block} />
  if (block.type === 'paragraph') return <MessageParagraph {...block} />
  return (
    <pre className={s.codeBlock}>
      <code>{block.content}</code>
    </pre>
  )
}

export function MessageContent({ content }: { content: string }) {
  const blocks = parseBlocks(content)
  if (blocks.length === 0) return null

  return (
    <div className={s.messageBody}>
      {withKeys(blocks, JSON.stringify).map(({ key, thing: block }) => (
        <MessageBlock key={key} block={block} />
      ))}
    </div>
  )
}
