const EACH = 0.25
export const FULL_SIZE = 1.6
const PULL = 70

export class Appetite {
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
