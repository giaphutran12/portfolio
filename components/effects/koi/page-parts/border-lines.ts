import type { Box } from '@/components/effects/koi/shared/box'

const UNDER_LENS = 'data-under-lens'
type Edge = 'Top' | 'Bottom'

/** One thin line of the page: the upper or lower border of an element. */
export interface BorderLine {
  element: HTMLElement
  edge: Edge
  thick: number
  /** Red, green, blue and how much covers, 0 to 1. */
  paint: readonly [number, number, number, number]
  isUnder: boolean
}

/** Reads `rgb(1, 2, 3)` and `rgba(1, 2, 3, 0.4)`, as styles are given back. */
function paintOf(color: string): BorderLine['paint'] | null {
  const numbers = color.match(/[\d.]+/g)?.map(Number)
  if (!(numbers && color.startsWith('rgb'))) return null
  const [r = 0, g = 0, b = 0, a = 1] = numbers
  return a > 0 ? [r / 255, g / 255, b / 255, a] : null
}

/** Every line of `root` and inside it that runs over the bare page. */
export function findBorderLines(root: HTMLElement): BorderLine[] {
  const rules: BorderLine[] = []
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
    if (element.offsetHeight === element.clientHeight) continue
    if (element.closest('[data-floats], button, input, svg')) continue
    const style = getComputedStyle(element)
    const isFrame = Number.parseFloat(style.borderLeftWidth) > 0
    if (isFrame) continue
    for (const edge of ['Top', 'Bottom'] as const) {
      const thick = Number.parseFloat(style[`border${edge}Width`])
      const paint = paintOf(style[`border${edge}Color`])
      if (thick > 0 && style[`border${edge}Style`] === 'solid' && paint) {
        rules.push({ element, edge, thick, paint, isUnder: false })
      }
    }
  }
  return rules
}

/** Where the line is in the window, on whole pixels of the screen. */
export function borderLineBox({ element, edge, thick }: BorderLine): Box {
  const { left, top, bottom, width } = element.getBoundingClientRect()
  const ratio = window.devicePixelRatio
  const at = edge === 'Top' ? top : bottom - thick
  return {
    left,
    top: Math.round(at * ratio) / ratio,
    width,
    height: thick,
  }
}

/** Hides the real line while the pond draws it, and shows it again after. */
export function putUnder(rule: BorderLine, isUnder: boolean) {
  if (rule.isUnder === isUnder) return
  rule.isUnder = isUnder
  const { element, edge } = rule
  const name = `${UNDER_LENS}-${edge.toLowerCase()}`
  if (isUnder) element.setAttribute(name, '')
  else element.removeAttribute(name)
}
