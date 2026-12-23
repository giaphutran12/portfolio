/** A finger that rested this long before it let go does not throw the page. */
const MEMORY_MS = 90
/** Pixels a finger may tremble and still be a tap. */
const TREMBLE = 8
/** How much of the way that is left goes by in one sixtieth of a second. */
export const GLIDE = 0.035
/** Fastest throw, in pixels a second. */
const FASTEST = 7000

interface Spot {
  y: number
  time: number
}

/** One finger on the page: whether it drags, and how hard it throws. */
export class Finger {
  private spots: Spot[] = []
  isDragging = false

  begin(y: number, time: number) {
    this.spots = [{ y, time }]
    this.isDragging = false
  }

  move(y: number, time: number) {
    const [first] = this.spots
    if (first && Math.abs(y - first.y) > TREMBLE) this.isDragging = true
    this.spots.push({ y, time })
    /** Before it drags, the first spot is needed to tell a tap. */
    if (this.isDragging) this.forget(time)
  }

  /**
   * It lets go. Returns how far the page glides on by itself, more than 0 for a
   * finger that went up. It starts out as fast as the finger was.
   */
  end(time: number): number {
    this.forget(time)
    const [first] = this.spots
    const last = this.spots.at(-1)
    if (!(this.isDragging && first && last) || last.time <= first.time) return 0
    const speed = ((first.y - last.y) / (last.time - first.time)) * 1000
    const throwing = Math.min(FASTEST, Math.max(-FASTEST, speed))
    return throwing / (GLIDE * 60)
  }

  private forget(time: number) {
    this.spots = this.spots.filter((spot) => time - spot.time <= MEMORY_MS)
  }
}
