import type { Box } from '@/components/effects/koi/shared/box'
import { clamp, type Point } from '@/components/effects/koi/shared/numbers'
import type { WindowView } from '@/components/effects/koi/shared/window-view'

const LIFTED = 0.05
const MIDDLE = 0.54
const NEAR_WORDS = [0.12, 0.88] as const
const LEAST_PEOPLE = 0.18
const LEAST_GROUND = 0.34

export interface AreaClaims {
  lastWords: Point | null
  people: Box | null
}

export interface FlyingArea {
  x: number
  y: number
  wide: number
  high: number
  flat: number
}

export const WHOLE_WINDOW: FlyingArea = {
  x: 0.5,
  y: MIDDLE,
  wide: 1,
  high: 1,
  flat: 0,
}

export function lastWordsInWindow(
  { lastWords }: AreaClaims,
  view: WindowView
): Point | null {
  if (!lastWords) return null
  const y = (lastWords.y - view.top) / view.height
  const isNear = y > NEAR_WORDS[0] && y < NEAR_WORDS[1]
  return isNear ? { x: lastWords.x / view.width, y } : null
}

const heightInWindow = (people: Box, view: WindowView) => ({
  top: clamp((people.top - view.top) / view.height),
  low: clamp((people.top + people.height - view.top) / view.height),
})

export function peopleBeside(
  { people }: AreaClaims,
  view: WindowView
): Box | null {
  if (!people) return null
  const { top, low } = heightInWindow(people, view)
  const isSeen = low - top >= LEAST_PEOPLE
  const isBeside = (people.left + people.width) / view.width < 0.9
  return isSeen && isBeside ? people : null
}

export function flyingAreaFor(calls: AreaClaims, view: WindowView): FlyingArea {
  const words = lastWordsInWindow(calls, view)
  if (words) return { ...WHOLE_WINDOW, ...words }
  const { people } = calls
  if (!people) return WHOLE_WINDOW
  const { top, low } = heightInWindow(people, view)
  if (low - top < LEAST_PEOPLE) return WHOLE_WINDOW
  if (peopleBeside(calls, view)) {
    const right = (people.left + people.width) / view.width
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
