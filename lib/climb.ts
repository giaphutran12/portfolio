export const LEFT_BELOW = 32

export const PARTS =
  '#main-content > section:not(#projects), #projects > *, footer'

export interface Place {
  part: number
  share: number
}

export interface Sizes {
  page: number
  window: number
  top: number
}

const root = () => document.documentElement

export const isClimbing = () => root().dataset.climb === 'yes'

const sizes = (): Sizes => ({
  page: root().scrollHeight,
  window: window.innerHeight,
  top: window.scrollY,
})

export function wayTo(climbs: boolean, { page, window, top }: Sizes): number {
  return Math.max(0, climbs ? page - window - top : top)
}

export const journey = () => wayTo(isClimbing(), sizes())

export function scrollAt(way: number): number {
  const { page, window } = sizes()
  const most = Math.max(0, page - window)
  const top = isClimbing() ? most - way : way
  return Math.min(most, Math.max(0, top))
}

export function aheadOf({ top, bottom }: { top: number; bottom: number }) {
  return isClimbing() ? window.innerHeight - bottom : top
}

const barHeight = () =>
  Number.parseFloat(
    getComputedStyle(root()).getPropertyValue('--bar-height')
  ) || 0

export interface Edges {
  top: number
  bottom: number
  above: number
  below: number
}

export function beginOf(
  { top, bottom, above, below }: Edges,
  screen: { window: number; bar: number }
): number {
  const free = screen.window - screen.bar
  const words = bottom - below - (top + above)
  if (words <= 0 || words > free) {
    return bottom - Math.max(0, below - LEFT_BELOW) - screen.window
  }
  return top + above - screen.bar - (free - words) / 2
}

export function beginningOf(element: Element): number {
  const { top, bottom } = element.getBoundingClientRect()
  const { paddingTop, paddingBottom } = getComputedStyle(element)
  const { scrollY, innerHeight } = window
  return beginOf(
    {
      top: top + scrollY,
      bottom: bottom + scrollY,
      above: Number.parseFloat(paddingTop) || 0,
      below: Number.parseFloat(paddingBottom) || 0,
    },
    { window: innerHeight, bar: barHeight() }
  )
}

const parts = () => Array.from(document.querySelectorAll(PARTS))

export function readPlace(): Place | null {
  const middle = window.innerHeight / 2
  let nearest: Place | null = null
  let least = Number.POSITIVE_INFINITY
  for (const [part, element] of parts().entries()) {
    const { top, bottom, height } = element.getBoundingClientRect()
    if (height === 0) continue
    const off = Math.max(top - middle, middle - bottom, 0)
    if (off >= least) continue
    least = off
    nearest = { part, share: (middle - top) / height }
  }
  return nearest
}

export function topFor({ part, share }: Place): number | null {
  const box = parts()[part]?.getBoundingClientRect()
  if (!box) return null
  const { scrollY, innerHeight } = window
  return scrollY + box.top + box.height * share - innerHeight / 2
}

export interface Mover {
  jump: (top: number) => void
  travel: (element: HTMLElement) => void
}

const plainMover: Mover = {
  jump: (top) => window.scrollTo({ top, behavior: 'instant' }),
  travel: (element) =>
    window.scrollTo({ top: beginningOf(element), behavior: 'smooth' }),
}
let mover = plainMover

export function setMover(next: Mover): () => void {
  mover = next
  return () => {
    mover = plainMover
  }
}

export function goTo(element: HTMLElement, isStill: boolean) {
  if (isClimbing()) mover.travel(element)
  else element.scrollIntoView({ behavior: isStill ? 'auto' : 'smooth' })
}

export function holdPlace(change: () => void) {
  const place = readPlace()
  change()
  const top = place && topFor(place)
  if (top !== null && Math.abs(top - window.scrollY) >= 1) mover.jump(top)
}
