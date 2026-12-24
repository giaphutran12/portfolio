import type { Box } from '@/components/effects/koi/shared/box'
import type { Drawn } from './under-water'

/** One block of real text, and a picture of it for the water to bend. */
export interface Words extends Drawn {
  fontSize: number
  texture: WebGLTexture | null
  /** Changes when the text does, so the picture is taken again. */
  signature: string
  /** Pixels of the picture for one of the page. */
  density: number
  /** Each line of letters, from the top left corner of the block. */
  lines: Box[]
  /** The size of the picture in CSS pixels, before any scaling. */
  size: { width: number; height: number } | null
}

function blockOf(node: Node): HTMLElement | null {
  let element = node.parentElement
  while (element && getComputedStyle(element).display.startsWith('inline')) {
    element = element.parentElement
  }
  return element
}

/** Every block that directly holds words, inside `root`. */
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

/** Where the letters really are. A block is often much wider than its text. */
function linesOf(element: HTMLElement): Box[] {
  const home = element.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(element)
  const lines: Box[] = []
  for (const { left, top, width, height } of range.getClientRects()) {
    if (width < 2) continue
    const line = lines.find(
      (other) => Math.abs(other.top - (top - home.top)) < height * 0.5
    )
    const x = left - home.left
    if (!line) {
      lines.push({ left: x, top: top - home.top, width, height })
      continue
    }
    const right = Math.max(line.left + line.width, x + width)
    line.left = Math.min(line.left, x)
    line.width = right - line.left
  }
  return lines
}
