import { mix, type Point, turnBetween } from './numbers'
import type { View } from './room'

/** How the flight fills the window: shares of its width and height. */
const FILLS = { width: 0.38, height: 0.31, middle: 0.54 } as const
/** The line changes its shape slowly and never comes round to the same. */
const DRIFT = 0.24
const BREATH = 0.41
const LOOKS = 48
const SWEEP = 1.4
const HANG = 0.65
/** It flies toward a spot so far ahead on its line, in circles it can fly. */
const LEAD = 1.4
/** The steepest it hurries along the line, in radians a second. */
const HASTE = 3
/** Round the last words it flies so much faster, and hardly slows in a loop. */
const STORM = { sweep: 1.7, hang: 1.05 } as const
/** Those words draw it in while they stand in this part of the window. */
const NEAR_WORDS = [0.12, 0.88] as const

/** The words it circles, by their middle. */
export type Lure = Point

interface Flyer extends Point {
  heading: number
  radius: number
}

/**
 * The line the dragon draws while nothing else calls it: a lying eight, upright
 * on a tall window, with one loop larger than the other. A bend to one side is
 * always followed by one to the other, so it never flies a ring.
 */
export class Brushwork {
  private along: number | null = null
  private clock = 0
  /** 0 anywhere on the page, 1 round the last words, and where they are. */
  private caught = 0
  private lure: Point = { x: 0.5, y: FILLS.middle }

  /** The spot of the line at an angle of the whole figure. */
  private spotAt(angle: number, view: View): Point {
    const { clock } = this
    const long = Math.sin(angle)
    const short = Math.sin(angle * 2 + 0.55 * Math.sin(clock * DRIFT * 2.7))
    const loop = 0.8 + 0.2 * Math.sin(angle + clock * BREATH)
    const lean = 0.3 * Math.sin(clock * DRIFT)
    const isTall = view.height > view.width
    const across = isTall ? short : long * loop
    const down = isTall ? long * loop : short
    return {
      x:
        view.width *
        (mix(0.5, this.lure.x, this.caught) +
          FILLS.width * (across + (isTall ? 0 : lean * down * 0.4))),
      y:
        view.top +
        view.height *
          (mix(FILLS.middle, this.lure.y, this.caught) +
            FILLS.height * (down + lean * across * 0.5)),
    }
  }

  /**
   * How fast it flies here, against its usual speed. It hangs in the loops and
   * sweeps through the middle in one stroke.
   */
  get tempo(): number {
    const loop = Math.sin(this.along ?? 0) ** 2
    return mix(
      mix(SWEEP, HANG, loop),
      mix(STORM.sweep, STORM.hang, loop),
      this.caught
    )
  }

  /** Where it joins the line: near, and without turning back. */
  private join(flyer: Flyer, view: View): number {
    let best = 0
    let least = Number.POSITIVE_INFINITY
    for (let look = 0; look < LOOKS; look++) {
      const angle = (look / LOOKS) * Math.PI * 2
      const spot = this.spotAt(angle, view)
      const next = this.spotAt(angle + 0.1, view)
      const far = Math.hypot(spot.x - flyer.x, spot.y - flyer.y)
      const way = Math.atan2(next.y - spot.y, next.x - spot.x)
      const to = Math.atan2(spot.y - flyer.y, spot.x - flyer.x)
      const cost =
        far / flyer.radius +
        Math.abs(turnBetween(flyer.heading, to)) * 2 +
        Math.abs(turnBetween(to, way)) * 1.5
      if (cost >= least) continue
      least = cost
      best = angle
    }
    return best
  }

  /** Its line moves over to the words slowly, so the flight never breaks. */
  private near(words: Lure | null, view: View, seconds: number) {
    const y = words ? (words.y - view.top) / view.height : -1
    const isNear = y > NEAR_WORDS[0] && y < NEAR_WORDS[1]
    if (words && isNear) this.lure = { x: words.x / view.width, y }
    this.caught += ((isNear ? 1 : 0) - this.caught) * Math.min(1, seconds * 1.6)
  }

  /** The next spot to fly to. It keeps ahead of the flyer. */
  ahead(
    flyer: Flyer,
    view: View,
    seconds: number,
    words: Lure | null = null
  ): Point {
    this.clock += seconds
    this.near(words, view, seconds)
    const lead = flyer.radius * LEAD
    let along = this.along ?? this.join(flyer, view)
    let spot = this.spotAt(along, view)
    /** Far from the line: after food, or a dive. It looks for it again. */
    const lost = Math.max(lead * 3, Math.max(view.width, view.height) * 0.6)
    if (Math.hypot(spot.x - flyer.x, spot.y - flyer.y) > lost) {
      along = this.join(flyer, view)
      spot = this.spotAt(along, view)
    }
    const step = (HASTE * seconds) / 4
    for (let i = 0; i < 4; i++) {
      if (Math.hypot(spot.x - flyer.x, spot.y - flyer.y) >= lead) break
      along += step
      spot = this.spotAt(along, view)
    }
    this.along = along
    return spot
  }
}
