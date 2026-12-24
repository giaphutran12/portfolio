/** Nobody sees the count run faster than this. */
export const LEAST_MS = 1600
/** The page opens after this long, whatever is still on its way. */
export const MOST_MS = 8000
const LAST_PUSH_MS = 900
/** From this share on everything is here, and the koi breaks away. */
export const ESCAPES_AT = 0.98
/** While something is missing the count stops short of that. */
const WAITS_AT = 0.97
/** From a full count until nothing of the opening is left. */
export const OPENS_MS = 1500

export interface Ready {
  fonts: number
  pictures: number
  koi: number
}

/** What is really here, from 0 to 1. */
export function shareOf({ fonts, pictures, koi }: Ready): number {
  return fonts * 0.2 + pictures * 0.35 + koi * 0.45
}

interface Moment {
  /** The number on screen now, 0 to 1. */
  shown: number
  /** What is really ready, 0 to 1. */
  ready: number
  /** Since the page began to open. */
  age: number
  /** Since the last frame. */
  step: number
}

/** The next number: never lower, never a jump, and at the end by `MOST_MS`. */
export function climb({ shown, ready, age, step }: Moment): number {
  const left = MOST_MS - age
  if (left <= 0) return 1
  const isAllHere = ready > 0.999 || left < LAST_PUSH_MS
  const goal = isAllHere ? 1 : Math.min(ready, WAITS_AT)
  const gap = Math.max(0, goal - shown)
  const soft = shown < ESCAPES_AT ? gap / 260 + 0.00004 : 1
  const pace = left < LAST_PUSH_MS ? gap / left : Math.min(1 / LEAST_MS, soft)
  return Math.min(1, shown + Math.min(gap, pace * step))
}
