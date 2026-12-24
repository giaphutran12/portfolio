import { mix, rise } from '@/components/effects/koi/shared/numbers'

/** Every bite makes him bigger by this share of his first size. */
const EACH = 0.05
/** As big as he gets, on the narrowest screen and on a wide one. */
const MOST = { narrow: 1.25, wide: 1.45 } as const
/** Widths of such screens, in pixels. */
const SCREENS = [360, 1150] as const
/** How firmly he grows into his new size. He is there in half a second. */
const PULL = 140

export const mostOn = (width: number) =>
  mix(MOST.narrow, MOST.wide, rise(...SCREENS, width))

/** How big the one animal has eaten himself. It is the only place that knows. */
export class Appetite {
  /** His size, 1 before the first bite. */
  size = 1
  private goal = 1
  private pace = 0

  take(pieces: number) {
    this.goal += EACH * pieces
  }

  /** He grows softly, and never past what the window has room for. */
  digest(seconds: number, width: number) {
    this.goal = Math.min(this.goal, mostOn(width))
    this.pace +=
      ((this.goal - this.size) * PULL - this.pace * 2 * Math.sqrt(PULL)) *
      seconds
    this.size += this.pace * seconds
  }
}
