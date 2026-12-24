import { clamp } from '@/components/effects/koi/shared/numbers'

const EASE = 0.13

export const MOST_SLIP_PX = 60

export class WindowLag {
  private owed = 0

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

  settle(moved: number) {
    this.owed = (moved * (1 - EASE)) / EASE
  }
}
