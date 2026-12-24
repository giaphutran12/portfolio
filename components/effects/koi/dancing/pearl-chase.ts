import {
  type Motion,
  stepFlight,
} from '@/components/effects/koi/motion/flight-motion'

import {
  clamp,
  mix,
  type Point,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { PearlLine } from './pearl-path'

/** The pearl flies so many seconds ahead of him, and at least so many pixels. */
const LEAD = { seconds: 0.43, least: 90 } as const
/** He plans for this turn, in radians a second, and keeps the rest in hand. */
const TURN = 2.25
/** How `fly` answers a turn and a speed that are asked for. */
const ANSWERS = { turn: 2.8, speed: 1.9 } as const
/** How quickly he takes up a speed, and how hard at most. */
const EAGER = 6
const MOST_PUSH = 1500
/** From this angle on the pearl counts as aside, and then as behind him. */
const ASIDE = [0.55, 0.9] as const
const BEHIND = [0.7, 1.3] as const
/** The pearl never flies more than this much faster than he does. */
const PEARL = 1.7
/** He thinks a figure through for so many seconds, in steps this long. */
const THOUGHT = { seconds: 3, step: 1 / 30 } as const
/** Time outside of the window counts against a figure, in pixels a second. */
const OUTSIDE = 1400

/** What `fly` needs to know of a course. */
export interface Steering {
  off: number
  speed: number
}

/** Asks for a turn in radians a second and for a speed, both without delay. */
export function steering(
  { speed }: Motion,
  { turn, wanted }: { turn: number; wanted: number }
): Steering {
  const push = clamp((wanted - speed) * EAGER, -MOST_PUSH, MOST_PUSH)
  return { off: turn / ANSWERS.turn, speed: speed + push / ANSWERS.speed }
}

/** How fast he may be, in pixels a second. */
export interface Speeds {
  least: number
  most: number
  /** While he still has to come round to the pearl. */
  round: number
}

/** He runs after the pearl, as fast as the bends of its line allow. */
export class Chase {
  private readonly line: PearlLine
  private readonly speeds: Speeds
  /** How far the pearl has come on its line. */
  private far: number

  constructor(line: PearlLine, from: number, speeds: Speeds) {
    this.line = line
    this.far = from
    this.speeds = speeds
  }

  get isOver(): boolean {
    return this.far >= this.line.length
  }

  /** The bend that leads right to the pearl. */
  next(seconds: number, dancer: Motion): Steering {
    const { line, speeds } = this
    const pearl = this.leadOn(seconds, dancer)
    const dx = pearl.x - dancer.x
    const dy = pearl.y - dancer.y
    const away = Math.max(1, Math.hypot(dx, dy))
    const off = turnBetween(dancer.heading, Math.atan2(dy, dx))
    const bend = (2 * Math.sin(clamp(off, -Math.PI / 2, Math.PI / 2))) / away
    const inBend = TURN / Math.max(1e-4, Math.abs(bend))
    const onLine = line.fastest(this.far - away, TURN)
    /** With the pearl behind him he comes round as hard as he can. */
    const isBehind = rise(BEHIND[0], BEHIND[1], Math.abs(off))
    const isAside = rise(ASIDE[0], ASIDE[1], Math.abs(off))
    const most = mix(speeds.most, speeds.round, isAside)
    return steering(dancer, {
      turn: clamp(
        mix(bend * dancer.speed, TURN * Math.sign(off), isBehind),
        -TURN,
        TURN
      ),
      wanted: Math.max(speeds.least, Math.min(most, inBend, onLine)),
    })
  }

  /** The pearl flies on as soon as he comes near. */
  private leadOn(seconds: number, dancer: Motion): Point {
    const most = Math.min(
      this.line.length,
      this.far + dancer.speed * PEARL * seconds
    )
    while (this.far < most && this.isNear(dancer)) this.far += 4
    return this.line.at(this.far)
  }

  private isNear({ x, y, speed }: Motion, by = 1): boolean {
    const pearl = this.line.at(this.far)
    const lead = Math.max(LEAD.least, speed * LEAD.seconds)
    return Math.hypot(pearl.x - x, pearl.y - y) < lead * by
  }

  /**
   * How well he would get into the figure from where he is: how far he flies
   * right behind the pearl in the next seconds, and inside of the window.
   */
  promise(
    dancer: Motion,
    radius: number,
    isInside: (spot: Point) => boolean
  ): number {
    const thought = new Chase(this.line, this.far, this.speeds)
    const motion: Motion = { ...dancer }
    const { seconds, step } = THOUGHT
    let sum = 0
    for (let time = 0; time < seconds && !thought.isOver; time += step) {
      const { off, speed } = thought.next(step, motion)
      stepFlight(motion, step, { off, speed, radius })
      if (thought.isNear(motion, 1.2)) sum += motion.speed * step
      if (!isInside(motion)) sum -= OUTSIDE * step
    }
    return sum
  }
}
