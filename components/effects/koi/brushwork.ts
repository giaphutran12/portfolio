import { clamp, mix, type Point, rise, turnBetween } from './numbers'
import type { View } from './room'
import type { Box } from './words'

/**
 * How the flight fills the window: shares of its width and height. The loops
 * reach over the edge, so his head swims out for a moment and comes round.
 */
const FILLS = { width: 0.525, height: 0.465, middle: 0.54 } as const
/** Beside people, or in any smaller part, it stays well inside. */
const CLOSE = { width: 0.38, height: 0.31 } as const
/** Above people on a tall window: a flat line, high up, so his body clears them. */
const ABOVE = { height: 0.2, lifted: 0.05 } as const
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

/** What calls for another place in the window than its middle. */
export interface Calls {
  /** The last words, by their middle: it storms round them. */
  words: Point | null
  /** People of a picture, whom it leaves in peace. */
  people: Box | null
}

/** The part of the window it draws in, in shares of the window. */
interface Field {
  x: number
  y: number
  wide: number
  high: number
  /** 1 where its line lies flat, above or below people. */
  flat: number
}

const WHOLE: Field = { x: 0.5, y: FILLS.middle, wide: 1, high: 1, flat: 0 }
/** People count once so much of the window is theirs, in height or width. */
const LEAST_PEOPLE = 0.18
/** It always keeps so much of the window for itself. */
const LEAST_FIELD = 0.34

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
  /** 0 anywhere on the page, 1 round the last words. */
  private caught = 0
  private readonly field: Field = { ...WHOLE }

  /** The spot of the line at an angle of the whole figure. */
  private spotAt(angle: number, view: View): Point {
    const { clock, field } = this
    const long = Math.sin(angle)
    const short = Math.sin(angle * 2 + 0.55 * Math.sin(clock * DRIFT * 2.7))
    const loop = 0.8 + 0.2 * Math.sin(angle + clock * BREATH)
    const lean = 0.3 * Math.sin(clock * DRIFT)
    const free = rise(0.92, 1, field.wide * field.high)
    const wide = mix(CLOSE.width, FILLS.width, free)
    const high = mix(
      mix(CLOSE.height, ABOVE.height, field.flat),
      FILLS.height,
      free
    )
    const isTall = view.height * field.high > view.width * field.wide
    const across = isTall ? short : long * loop
    const down = isTall ? long * loop : short
    return {
      x:
        view.width *
        (field.x +
          wide * field.wide * (across + (isTall ? 0 : lean * down * 0.4))),
      y:
        view.top +
        view.height *
          (field.y + high * field.high * (down + lean * across * 0.5)),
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

  rejoin() {
    this.along = null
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

  /** Where it may draw now: round the words, beside the people, or anywhere. */
  private fieldFor({ words, people }: Calls, view: View): Field {
    const y = words ? (words.y - view.top) / view.height : -1
    if (words && y > NEAR_WORDS[0] && y < NEAR_WORDS[1]) {
      return { ...WHOLE, x: words.x / view.width, y }
    }
    if (!people) return WHOLE
    const top = clamp((people.top - view.top) / view.height)
    const low = clamp((people.top + people.height - view.top) / view.height)
    if (low - top < LEAST_PEOPLE) return WHOLE
    const right = (people.left + people.width) / view.width
    if (right < 0.9) {
      const wide = Math.max(LEAST_FIELD, 1 - right)
      return { ...WHOLE, x: 1 - wide / 2, wide }
    }
    const high = Math.max(LEAST_FIELD, top, 1 - low)
    const middle = high / 2 - ABOVE.lifted
    return { ...WHOLE, y: top >= 1 - low ? middle : 1 - middle, high, flat: 1 }
  }

  /** Its line moves over there slowly, so the flight never breaks. */
  private moveField(calls: Calls, view: View, seconds: number) {
    const { field } = this
    const wanted = this.fieldFor(calls, view)
    const share = Math.min(1, seconds * 1.6)
    for (const side of ['x', 'y', 'wide', 'high', 'flat'] as const) {
      field[side] += (wanted[side] - field[side]) * share
    }
    const y = calls.words ? (calls.words.y - view.top) / view.height : -1
    const isNear = y > NEAR_WORDS[0] && y < NEAR_WORDS[1]
    this.caught += ((isNear ? 1 : 0) - this.caught) * share
  }

  /** The next spot to fly to. It keeps ahead of the flyer. */
  ahead(
    flyer: Flyer,
    view: View,
    seconds: number,
    calls: Calls = { words: null, people: null }
  ): Point {
    this.clock += seconds
    this.moveField(calls, view, seconds)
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
