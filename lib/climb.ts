/**
 * Which way the page goes. With a mouse or a trackpad the hero stands at the
 * bottom of the page and the reader climbs. With a finger, with reduced motion
 * or without scripts the page runs down, as pages do. `climb-start.ts` decides
 * once, before anything is painted.
 *
 * "How far along are we" is asked here and nowhere else.
 */

/** Empty room that stays in view under the first row of a tall section. */
export const LEFT_BELOW = 32

/** Everything the page is built of, in the order it is told. */
export const PARTS =
  '#main-content > section:not(#projects), #projects > *, footer'

/** A place that stays true when the page grows: a part, and a share of it. */
export interface Place {
  part: number
  /** Where the middle of the window is in that part, 0 at its top. */
  share: number
}

/** A page in numbers: how tall it is, how tall the window, where that stands. */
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

/** Pixels between the hero and a scroll, for a page that climbs or runs down. */
export function wayTo(climbs: boolean, { page, window, top }: Sizes): number {
  return Math.max(0, climbs ? page - window - top : top)
}

/** How far the reader has come from the hero, in pixels. */
export const journey = () => wayTo(isClimbing(), sizes())

/** The scroll that is so many pixels from the hero. */
export function scrollAt(way: number): number {
  const { page, window } = sizes()
  const most = Math.max(0, page - window)
  const top = isClimbing() ? most - way : way
  return Math.min(most, Math.max(0, top))
}

/** Pixels from the hero's side of the window to where a box begins. */
export function aheadOf({ top, bottom }: { top: number; bottom: number }) {
  return isClimbing() ? window.innerHeight - bottom : top
}

const barHeight = () =>
  Number.parseFloat(
    getComputedStyle(root()).getPropertyValue('--bar-height')
  ) || 0

/** A section on the page: its edges, and the empty room inside them. */
export interface Edges {
  top: number
  bottom: number
  above: number
  below: number
}

/**
 * The scroll at which a section begins for the reader. If its words fit under
 * the bar they stand in the middle there. A taller section is met at its lower
 * edge, with its headline pinned under the bar and its first row right below.
 */
export function beginOf(
  { top, bottom, above, below }: Edges,
  screen: { window: number; bar: number }
): number {
  const free = screen.window - screen.bar
  const words = bottom - below - (top + above)
  /** Something without a height only marks where a section begins. */
  if (words <= 0 || words > free) {
    return bottom - Math.max(0, below - LEFT_BELOW) - screen.window
  }
  return top + above - screen.bar - (free - words) / 2
}

/** The same, for a section of this page as it stands now. */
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

/** Where the reader is now. */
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

/** The scroll that shows a place again, however tall the page is by now. */
export function topFor({ part, share }: Place): number | null {
  const box = parts()[part]?.getBoundingClientRect()
  if (!box) return null
  const { scrollY, innerHeight } = window
  return scrollY + box.top + box.height * share - innerHeight / 2
}

/** Whoever moves the page. Without scripts for the climb the browser does. */
export interface Mover {
  /** There at once. */
  jump: (top: number) => void
  /** There in one soft move. */
  travel: (element: HTMLElement) => void
}

const plainMover: Mover = {
  jump: (top) => window.scrollTo({ top, behavior: 'instant' }),
  travel: (element) =>
    window.scrollTo({ top: beginningOf(element), behavior: 'smooth' }),
}
let mover = plainMover

/** Hands the page to somebody else to move. Returns how to take it back. */
export function setMover(next: Mover): () => void {
  mover = next
  return () => {
    mover = plainMover
  }
}

/** Brings a section to the reader, on a page that goes either way. */
export function goTo(element: HTMLElement, isStill: boolean) {
  if (isClimbing()) mover.travel(element)
  else element.scrollIntoView({ behavior: isStill ? 'auto' : 'smooth' })
}

/** Changes the page while the reader keeps the same words before them. */
export function holdPlace(change: () => void) {
  const place = readPlace()
  change()
  const top = place && topFor(place)
  if (top !== null && Math.abs(top - window.scrollY) >= 1) mover.jump(top)
}
