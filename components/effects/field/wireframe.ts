import { clamp } from '@/utils/math'
import { makeNoise, type Noise } from './noise'

/** On the floor of the pond: fewer lines, wound into loose knots. */
export const POND_LINES: Look = { gap: 17, sway: 1.15 }
export const CLOTH_LINES: Look = { gap: 10, sway: 1 }

const POINT_GAP = 24
const OVERSCAN = 120
const FRAME_MS = 1000 / 60

const WAVE_X = 64
const WAVE_Y = 40
const WAVE_TURNS = 20

const SPRING = 0.0052
const DAMPING = 0.94
const FARTHEST_SHIFT = 340
const SCROLL_DRAG = 0.024

const PUSH_RADIUS = 230
const MOST_EXTRA_RADIUS = 120
const STANDING_PUSH = 1.25
const MOVING_PUSH = 0.12
const FASTEST_PUSH = 60
const SWEEP_ALONG = 0.035

/** Floats per point in `vertices`: x, y, line number. */
export const STRIDE = 3

interface Look {
  gap: number
  sway: number
}

export interface Pusher {
  x: number
  y: number
  /** Pixels since the last frame. */
  vx: number
  vy: number
  strength: number
}

const NO_PUSH = [0, 0] as const

function pushAt(x: number, y: number, pusher: Pusher | null) {
  if (!pusher) return NO_PUSH
  const { vx, vy, strength } = pusher
  const speed = Math.hypot(vx, vy)
  const reach = PUSH_RADIUS + Math.min(speed * 2, MOST_EXTRA_RADIUS)
  const dx = x - pusher.x
  const dy = y - pusher.y
  const distance = Math.hypot(dx, dy) || 1
  if (distance >= reach) return NO_PUSH
  const near = (1 - distance / reach) * strength
  const force = STANDING_PUSH + Math.min(speed, FASTEST_PUSH) * MOVING_PUSH
  const away = (near * force) / distance
  const along = near * SWEEP_ALONG
  return [dx * away + vx * along, dy * away + vy * along] as const
}

const dragAt = (x: number, scrolled: number) =>
  scrolled * SCROLL_DRAG * (1 + 0.7 * Math.sin(x * 0.009))

/** The gold lines as cloth: a slow wave, plus springs that get shoved. */
export class Wireframe {
  lines = 0
  pointsPerLine = 0
  vertices = new Float32Array(0)
  private shift = new Float32Array(0)
  private speed = new Float32Array(0)
  private timeMs = 0
  private noise: Noise
  private look: Look

  constructor(look: Look, seed: number) {
    this.look = look
    this.noise = makeNoise(seed)
  }

  resize(width: number, height: number) {
    this.lines = Math.ceil((width + OVERSCAN * 2) / this.look.gap) + 1
    this.pointsPerLine = Math.ceil((height + OVERSCAN * 2) / POINT_GAP) + 1
    const points = this.lines * this.pointsPerLine
    this.shift = new Float32Array(points * 2)
    this.speed = new Float32Array(points * 2)
    this.vertices = new Float32Array(points * STRIDE)
    this.layPoints()
  }

  step(elapsedMs: number, pusher: Pusher | null, scrolled: number) {
    this.timeMs += elapsedMs
    if (elapsedMs > 0) this.shove(elapsedMs / FRAME_MS, pusher, scrolled)
    this.layPoints()
  }

  private shove(frames: number, pusher: Pusher | null, scrolled: number) {
    const damping = DAMPING ** frames
    this.eachPoint((point, x, y) => {
      const [pushX, pushY] = pushAt(x, y, pusher)
      this.spring(point * 2, pushX, frames, damping)
      this.spring(point * 2 + 1, pushY - dragAt(x, scrolled), frames, damping)
    })
  }

  private spring(axis: number, push: number, frames: number, damping: number) {
    const shift = this.shift[axis] ?? 0
    const pulled = (this.speed[axis] ?? 0) + (push - shift * SPRING) * frames
    const speed = pulled * damping
    this.speed[axis] = speed
    this.shift[axis] = clamp(
      -FARTHEST_SHIFT,
      shift + speed * frames,
      FARTHEST_SHIFT
    )
  }

  private layPoints() {
    const { shift, vertices } = this
    this.eachPoint((point, x, y, line) => {
      const turn = this.turnAt(x, y)
      const { sway } = this.look
      const at = point * STRIDE
      vertices[at] =
        x + Math.cos(turn) * WAVE_X * sway + (shift[point * 2] ?? 0)
      vertices[at + 1] =
        y + Math.sin(turn) * WAVE_Y * sway + (shift[point * 2 + 1] ?? 0)
      vertices[at + 2] = line
    })
  }

  private turnAt(x: number, y: number) {
    const driftX = this.timeMs * 0.0125
    const driftY = this.timeMs * 0.005
    return this.noise((x + driftX) * 0.002, (y + driftY) * 0.0015) * WAVE_TURNS
  }

  private eachPoint(
    visit: (point: number, x: number, y: number, line: number) => void
  ) {
    for (let line = 0; line < this.lines; line++) {
      const x = line * this.look.gap - OVERSCAN
      const first = line * this.pointsPerLine
      for (let index = 0; index < this.pointsPerLine; index++) {
        visit(first + index, x, index * POINT_GAP - OVERSCAN, line)
      }
    }
  }
}
