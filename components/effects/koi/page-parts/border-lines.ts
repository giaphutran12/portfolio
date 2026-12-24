import type { Box } from '@/components/effects/koi/shared/box'
import { snapTo } from './screen-pixels'
import type { Drawn } from './under-water'

const EDGES = ['Top', 'Bottom'] as const

type Edge = (typeof EDGES)[number]

export interface BorderLine extends Drawn {
  edge: Edge
  thick: number
  paint: readonly [number, number, number, number]
}

function paintOf(color: string): BorderLine['paint'] | null {
  const numbers = color.match(/[\d.]+/g)?.map(Number)
  if (!(numbers && color.startsWith('rgb'))) return null
  const [r = 0, g = 0, b = 0, a = 1] = numbers
  return a > 0 ? [r / 255, g / 255, b / 255, a] : null
}

const hasBorders = (element: HTMLElement) =>
  element.offsetHeight !== element.clientHeight &&
  !element.closest('[data-floats], button, input, svg')

function linesOf(element: HTMLElement): BorderLine[] {
  const style = getComputedStyle(element)
  const isFrame = Number.parseFloat(style.borderLeftWidth) > 0
  if (isFrame) return []
  return EDGES.flatMap((edge) => {
    const thick = Number.parseFloat(style[`border${edge}Width`])
    const paint = paintOf(style[`border${edge}Color`])
    const isSolid = thick > 0 && style[`border${edge}Style`] === 'solid'
    if (!(isSolid && paint)) return []
    const mark = `data-under-lens-${edge.toLowerCase()}`
    return [{ element, edge, thick, paint, mark, isUnder: false }]
  })
}

export const findBorderLines = (root: HTMLElement): BorderLine[] =>
  [root, ...root.querySelectorAll<HTMLElement>('*')]
    .filter(hasBorders)
    .flatMap(linesOf)

export function borderLineBox(
  { element, edge, thick }: BorderLine,
  pixelRatio: number
): Box {
  const { left, top, bottom, width } = element.getBoundingClientRect()
  const at = edge === 'Top' ? top : bottom - thick
  return {
    left,
    top: snapTo(at, pixelRatio),
    width,
    height: thick,
  }
}
