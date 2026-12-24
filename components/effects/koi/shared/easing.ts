import { clamp } from './numbers'

export const easeToward = (
  now: number,
  goal: number,
  perSecond: number,
  seconds: number
) => now + (goal - now) * Math.min(1, seconds * perSecond)

export const stepToward = (now: number, goal: number, most: number) =>
  now + clamp(goal - now, -most, most)

export const springSpeed = (
  gap: number,
  speed: number,
  pull: number,
  seconds: number
) => speed + (gap * pull - speed * 2 * Math.sqrt(pull)) * seconds
