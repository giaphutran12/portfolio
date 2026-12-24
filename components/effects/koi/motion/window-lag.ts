import { clamp } from '@/components/effects/koi/shared/numbers'

const EASE = 0.13

/** Farthest a body may slip in the window in one tick, in pixels. */
export const MOST_SLIP_PX = 60

/**
 * Follows the window softly, and is never farther behind it than `most`. What
 * it lags behind it makes up for later, neither more nor less.
 */
export class WindowLag {
  private owed = 0

  /** The window moved so far. Returns how far to go along in this tick. */
  follow(moved: number, most: number): number {
    const before = this.owed
    this.owed += moved
    const soft = this.owed * EASE
    this.owed -= soft
    const low = Math.max(-most, before - MOST_SLIP_PX)
    const high = Math.min(most, before + MOST_SLIP_PX)
    const rest = this.owed - clamp(this.owed, low, high)
    this.owed -= rest
    return soft + rest
  }

  /** As if the window had been moving like this for a while already. */
  settle(moved: number) {
    this.owed = (moved * (1 - EASE)) / EASE
  }
}
