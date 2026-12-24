import { stepToward } from '@/components/effects/koi/shared/easing'
import { clamp } from '@/components/effects/koi/shared/numbers'

export const FASTEST_TURN = 2.5

export interface FlightCourse {
  heading: number
  speed: number
  jaw?: number
  look?: { x: number; y: number }
  stares?: boolean
  hungry?: number
  roll?: number
  turnToMake?: number
  radius?: number
  nimble?: number
  steady?: number
}

export interface Motion {
  x: number
  y: number
  heading: number
  turnSpeed: number
  speed: number
}

export function stepFlight(
  motion: Motion,
  seconds: number,
  {
    off,
    speed,
    radius,
    nimble = 1,
  }: { off: number; speed: number; radius: number; nimble?: number }
) {
  const fastest = Math.min(FASTEST_TURN * nimble, motion.speed / radius)
  const wanted = clamp(off * 2.8 * nimble, -fastest, fastest)
  const slew = FASTEST_TURN * nimble ** 2 * seconds * 3.6
  motion.turnSpeed = stepToward(motion.turnSpeed, wanted, slew)
  motion.heading += motion.turnSpeed * seconds
  const push = clamp((speed - motion.speed) * 1.9, -1100, 1500) * nimble ** 2
  motion.speed = clamp(motion.speed + push * seconds, 90, 2600)
  motion.x += Math.cos(motion.heading) * motion.speed * seconds
  motion.y += Math.sin(motion.heading) * motion.speed * seconds
}
