const STEP = 6
const LENGTH = 640

/** What the head did at one place, for the body to do when it gets there. */
export interface Mark {
  bend: number
  roll: number
  depth: number
}

/** Remembers what the head did along its way, by distance swum. */
export class Trail {
  private marks: Mark[] = Array.from({ length: LENGTH }, () => ({
    bend: 0,
    roll: 0,
    depth: 0,
  }))
  private swum = 0
  private written = 0

  /** Writes down what the head does while it moves on by `far`. */
  add(far: number, mark: Mark) {
    this.swum += far
    while (this.written * STEP <= this.swum) {
      const spot = this.marks[this.written % LENGTH]
      if (spot) Object.assign(spot, mark)
      this.written += 1
    }
    const newest = this.marks[this.written % LENGTH]
    if (newest) Object.assign(newest, mark)
  }

  /** What the head did `back` pixels ago. */
  read(back: number): Mark {
    const place = Math.max(0, (this.swum - back) / STEP)
    const oldest = Math.max(0, this.written - LENGTH + 2)
    const index = Math.max(oldest, Math.floor(place))
    const share = Math.min(1, Math.max(0, place - index))
    const from = this.marks[index % LENGTH]
    const to = this.marks[(index + 1) % LENGTH] ?? from
    if (!(from && to)) return { bend: 0, roll: 0, depth: 0 }
    return {
      bend: from.bend + (to.bend - from.bend) * share,
      roll: from.roll + (to.roll - from.roll) * share,
      depth: from.depth + (to.depth - from.depth) * share,
    }
  }

  /** The body is put down fresh: all of it did the same. */
  fill(mark: Mark) {
    for (const spot of this.marks) Object.assign(spot, mark)
  }
}
