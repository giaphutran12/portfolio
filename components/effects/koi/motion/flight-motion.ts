import { stepToward } from '@/components/effects/koi/shared/easing'
import { clamp } from '@/components/effects/koi/shared/numbers'

/** Quickest it ever turns, in radians a second. 2.4 degrees a picture. */
export const FASTEST_TURN = 2.5

export interface FlightCourse {
  /** Where it wants to go, as a heading on the page. */
  heading: number
  /** Speed it settles at in level flight. */
  speed: number
  jaw?: number
  /** Where it looks, on the page. */
  look?: { x: number; y: number }
  /** 1 when that is food within reach: then the whole face turns to it. */
  hungry?: number
  /** How far he is rolled around his own length, in a move of the dance. */
  roll?: number
  /** The turn still to make, when it must go round on one side. */
  turnToMake?: number
  /** The circle it turns on, in pixels, if not the smallest. */
  radius?: number
  /** How much quicker than usual it may turn, 1 is usual. */
  nimble?: number
  /** 1 keeps to the course exactly, 0 sways about it. */
  steady?: number
}

/** Where something flies, and how. */
export interface Motion {
  x: number
  y: number
  heading: number
  turnSpeed: number
  speed: number
}

/**
 * One moment of flight: it has weight, so it leans into a turn and builds up
 * speed. Used to fly, and to think ahead about how a flight would go.
 */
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
