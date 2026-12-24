/** Every bite takes him so much of what is left on the way to his full size. */
const EACH = 0.25
/** As big as he gets. A koi of this size still fits the window of a phone. */
export const FULL_SIZE = 1.6
/** How firmly he grows. He swells past the new size first, and settles on it. */
const PULL = 70

/** How big the one animal has eaten himself. It is the only place that knows. */
export class Appetite {
  /** His size, 1 before the first bite. */
  size = 1
  private goal = 1
  private pace = 0

  take(pieces: number) {
    this.goal += (FULL_SIZE - this.goal) * (1 - (1 - EACH) ** pieces)
  }

  digest(seconds: number) {
    this.pace +=
      ((this.goal - this.size) * PULL - this.pace * Math.sqrt(PULL) * 0.8) *
      seconds
    this.size = Math.min(FULL_SIZE, this.size + this.pace * seconds)
  }
}
