const MEMORY_MS = 90
const TREMBLE = 8
export const GLIDE = 0.035
const FASTEST = 7000

interface Spot {
  y: number
  time: number
}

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
    if (this.isDragging) this.forget(time)
  }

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
