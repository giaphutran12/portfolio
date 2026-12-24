import type { Box } from '@/components/effects/koi/shared/box'
import type { Drawn } from './under-water'

export interface Words extends Drawn {
  fontSize: number
  texture: WebGLTexture | null
  signature: string
  density: number
  lines: Box[]
  size: { width: number; height: number } | null
}

function blockOf(node: Node): HTMLElement | null {
  let element = node.parentElement
  while (element && getComputedStyle(element).display.startsWith('inline')) {
    element = element.parentElement
  }
  return element
}

export function findWords(root: HTMLElement): Words[] {
  const blocks = new Set<HTMLElement>()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const block = isRead(walker.currentNode) && blockOf(walker.currentNode)
    if (block) blocks.add(block)
  }
  const all = [...blocks]
  return all
    .filter((block) => !all.some((e) => e !== block && e.contains(block)))
    .map(wordsOf)
}

const isRead = ({ textContent, parentElement }: Node) =>
  Boolean(textContent?.trim()) &&
  !parentElement?.closest('svg, video, [data-floats], .sr-only')

const wordsOf = (element: HTMLElement): Words => ({
  element,
  mark: 'data-under-water',
  fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
  texture: null,
  signature: '',
  density: 1,
  isUnder: false,
  size: null,
  lines: linesOf(element),
})

function addToLine(lines: Box[], piece: Box) {
  const line = lines.find(
    ({ top }) => Math.abs(top - piece.top) < piece.height * 0.5
  )
  if (!line) {
    lines.push(piece)
    return
  }
  const right = Math.max(line.left + line.width, piece.left + piece.width)
  line.left = Math.min(line.left, piece.left)
  line.width = right - line.left
}

function linesOf(element: HTMLElement): Box[] {
  const home = element.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(element)
  const lines: Box[] = []
  for (const { left, top, width, height } of range.getClientRects()) {
    if (width < 2) continue
    const x = left - home.left
    addToLine(lines, { left: x, top: top - home.top, width, height })
  }
  return lines
}
