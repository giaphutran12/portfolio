import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'

/** The page has to run so fast before it dives, in pixels a second. */
const STARTS = 550
/** And so slow again before it stops. In between it goes on as it was. */
const STOPS = 220
/** Here a dive is as straight and as fast as it gets. */
const FULL = 8000
const FASTEST = 9000
/** How quickly it notices more speed, and less, in one tick. */
const NOTICES = 0.45
const FORGETS = 0.3
/** Seconds from the end of a dive to its usual flight. */
export const BRAKING = 0.5
/** Where the head stands in the window: a fast dive goes farther. */
const LOW = [0.63, 0.73] as const
const HIGH = [0.37, 0.28] as const
/** The bar of the page, and the length of the face before the neck. */
const ROOF = 172

/**
 * Tells when the page runs so fast that the dragon has to dive along, and which
 * way. It only knows how far the window moved.
 */
export class Dive {
  /** How fast the page runs, noticed quickly. Pixels a second. */
  gust = 0
  /** 1 down, -1 up. */
  way: 1 | -1 = 1
  isOn = false
  /** Seconds left of the braking after it. */
  braking = 0

  sense(moved: number, seconds: number) {
    const speed = clamp(moved / seconds, -FASTEST, FASTEST)
    const isMore = speed * this.gust < 0 || Math.abs(speed) > this.speed
    this.gust += (speed - this.gust) * (isMore ? NOTICES : FORGETS)
    this.braking = Math.max(0, this.braking - seconds)
    const isTurned = this.gust * this.way < 0
    if (this.speed > STARTS || (this.isOn && isTurned && this.speed > STOPS)) {
      this.way = this.gust > 0 ? 1 : -1
      this.isOn = true
      this.braking = 0
    } else if (this.isOn && this.speed < STOPS) {
      this.isOn = false
      this.braking = BRAKING
    }
  }

  get speed() {
    return Math.abs(this.gust)
  }

  /** 0 a slow dive, 1 the fastest. */
  get power() {
    return rise(STARTS * 0.8, FULL, this.speed)
  }

  get isBusy() {
    return this.isOn || this.braking > 0
  }

  /** The height in the window where the head wants to be. */
  placeIn(height: number): number {
    const [from, to] = this.way > 0 ? LOW : HIGH
    const place = height * mix(from, to, this.power)
    return this.way > 0 ? place : Math.max(place, Math.min(ROOF, height * 0.39))
  }

  /** Nothing of the dive is left, for another way of moving. */
  end() {
    this.isOn = false
    this.braking = 0
  }
}

const EASE = 0.13
/** Farthest a body may slip in the window in one tick, in pixels. */
export const SLIP = 60

/**
 * Follows the window softly, and is never farther behind it than `most`. What
 * it lags behind it makes up for later, neither more nor less.
 */
export class Lag {
  private owed = 0

  /** The window moved so far. Returns how far to go along in this tick. */
  follow(moved: number, most: number): number {
    const before = this.owed
    this.owed += moved
    const soft = this.owed * EASE
    this.owed -= soft
    const low = Math.max(-most, before - SLIP)
    const high = Math.min(most, before + SLIP)
    const rest = this.owed - clamp(this.owed, low, high)
    this.owed -= rest
    return soft + rest
  }

  /** As if the window had been moving like this for a while already. */
  settle(moved: number) {
    this.owed = (moved * (1 - EASE)) / EASE
  }
}
