import type { Box } from '@/components/effects/koi/shared/box'
import { clamp, type Point } from '@/components/effects/koi/shared/numbers'
import type { WindowView } from '@/components/effects/koi/shared/window-view'

/** Above people on a tall window he keeps high up, so his body clears them. */
const LIFTED = 0.05
/** The middle of the window, below the bar of the page. */
const MIDDLE = 0.54
/** The last words call him while they stand in this part of the window. */
const NEAR_WORDS = [0.12, 0.88] as const
/** People count once so much of the window is theirs, in height or width. */
const LEAST_PEOPLE = 0.18
/** He always keeps so much of the window for himself. */
const LEAST_GROUND = 0.34

/** What calls for another place in the window than its middle. */
export interface AreaClaims {
  /** The last words, by their middle: he dances round them. */
  lastWords: Point | null
  /** People of a picture, whom he leaves in peace. */
  people: Box | null
}

/** The part of the window he flies in, in shares of the window. */
export interface FlyingArea {
  x: number
  y: number
  wide: number
  high: number
  /** 1 where his line lies flat, above or below people. */
  flat: number
}

export const WHOLE_WINDOW: FlyingArea = {
  x: 0.5,
  y: MIDDLE,
  wide: 1,
  high: 1,
  flat: 0,
}

/** The last words in shares of the window, while they are well inside it. */
export function lastWordsInWindow(
  { lastWords }: AreaClaims,
  view: WindowView
): Point | null {
  if (!lastWords) return null
  const y = (lastWords.y - view.top) / view.height
  const isNear = y > NEAR_WORDS[0] && y < NEAR_WORDS[1]
  return isNear ? { x: lastWords.x / view.width, y } : null
}

/** Where he may fly now: round the words, beside the people, or anywhere. */
export function flyingAreaFor(calls: AreaClaims, view: WindowView): FlyingArea {
  const words = lastWordsInWindow(calls, view)
  if (words) return { ...WHOLE_WINDOW, ...words }
  const { people } = calls
  if (!people) return WHOLE_WINDOW
  const top = clamp((people.top - view.top) / view.height)
  const low = clamp((people.top + people.height - view.top) / view.height)
  if (low - top < LEAST_PEOPLE) return WHOLE_WINDOW
  const right = (people.left + people.width) / view.width
  if (right < 0.9) {
    const wide = Math.max(LEAST_GROUND, 1 - right)
    return { ...WHOLE_WINDOW, x: 1 - wide / 2, wide }
  }
  const high = Math.max(LEAST_GROUND, top, 1 - low)
  const middle = high / 2 - LIFTED
  return {
    ...WHOLE_WINDOW,
    y: top >= 1 - low ? middle : 1 - middle,
    high,
    flat: 1,
  }
}
