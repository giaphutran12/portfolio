export const LEAST_MS = 1600
export const MOST_MS = 8000
const LAST_PUSH_MS = 900
export const ESCAPES_AT = 0.98
const WAITS_AT = 0.97
export const OPENS_MS = 1500

export interface Ready {
  fonts: number
  pictures: number
  koi: number
}

export function shareOf({ fonts, pictures, koi }: Ready): number {
  return fonts * 0.2 + pictures * 0.35 + koi * 0.45
}

interface Moment {
  shown: number
  ready: number
  age: number
  step: number
}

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
