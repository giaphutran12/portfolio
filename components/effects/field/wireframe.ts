import { Noise } from './noise'

const LINE_GAP = 10
/** On the floor of the pond: fewer lines, wound into loose knots. */
export const POND = { gap: 17, sway: 1.15, turns: 20 } as const
const CLOTH = { gap: LINE_GAP, sway: 1, turns: 20 } as const
const POINT_GAP = 24
const OVERSCAN = 120
const WAVE_X = 64
const WAVE_Y = 40

const SPRING = 0.0052
const DAMPING = 0.94
const FARTHEST = 340
const PUSH_RADIUS = 230
const STANDING_PUSH = 1.25
const MOVING_PUSH = 0.12
const SWEEP_ALONG = 0.035
const BODY_REACH = 150
const FRAME = 1000 / 60

/** Floats per point in `vertices`: x, y, heat, line number. */
export const STRIDE = 4

export interface Body {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Pusher {
  x: number
  y: number
  vx: number
  vy: number
  strength: number
}

/** The gold lines as cloth: a slow wave, plus springs that get shoved. */
export class Wireframe {
  lines = 0
  pointsPerLine = 0
  vertices = new Float32Array(0)
  shift = new Float32Array(0)
  time = 0
  noise = new Noise(Math.random())
  speed = new Float32Array(0)
  private look: { gap: number; sway: number; turns: number }

  constructor(look: { gap: number; sway: number; turns: number } = CLOTH) {
    this.look = look
  }

  resize(width: number, height: number) {
    this.lines = Math.ceil((width + OVERSCAN * 2) / this.look.gap) + 1
    this.pointsPerLine = Math.ceil((height + OVERSCAN * 2) / POINT_GAP) + 1
    const points = this.lines * this.pointsPerLine
    this.shift = new Float32Array(points * 2)
    this.speed = new Float32Array(points * 2)
    this.vertices = new Float32Array(points * STRIDE)
    this.step(0, [], [], 0)
  }

  step(
    elapsed: number,
    pushers: readonly Pusher[],
    bodies: readonly Body[],
    scrolled: number
  ) {
    this.time += elapsed
    const { shift, speed, vertices, noise, time } = this
    const { sway, turns } = this.look
    const pace = Math.min(elapsed / FRAME, 3)
    const damping = DAMPING ** pace

    for (let line = 0; line < this.lines; line++) {
      const baseX = line * this.look.gap - OVERSCAN
      const drag = scrolled * 0.024 * (1 + 0.7 * Math.sin(baseX * 0.009))

      for (let index = 0; index < this.pointsPerLine; index++) {
        const point = line * this.pointsPerLine + index
        const at = point * 2
        const baseY = index * POINT_GAP - OVERSCAN
        const angle =
          noise.perlin2(
            (baseX + time * 0.0125) * 0.002,
            (baseY + time * 0.005) * 0.0015
          ) * turns
        const restX = baseX + Math.cos(angle) * WAVE_X * sway
        const restY = baseY + Math.sin(angle) * WAVE_Y * sway

        if (pace > 0) {
          let pushX = 0
          let pushY = -drag

          for (const pusher of pushers) {
            const dx = baseX - pusher.x
            const dy = baseY - pusher.y
            const pace2 = Math.hypot(pusher.vx, pusher.vy)
            const reach = PUSH_RADIUS + Math.min(pace2 * 2, 120)
            const distance = Math.hypot(dx, dy) || 1
            if (distance >= reach) continue
            const near = (1 - distance / reach) * pusher.strength
            const force =
              near * (STANDING_PUSH + Math.min(pace2, 60) * MOVING_PUSH)
            pushX += (dx / distance) * force + pusher.vx * near * SWEEP_ALONG
            pushY += (dy / distance) * force + pusher.vy * near * SWEEP_ALONG
          }

          for (const body of bodies) {
            if (baseY < body.top - 40 || baseY > body.bottom + 40) continue
            const middle = (body.left + body.right) / 2
            const side = baseX < middle ? -1 : 1
            const outside = side < 0 ? body.left - baseX : baseX - body.right
            if (outside > BODY_REACH) continue
            pushX += side * (1 - Math.max(outside, 0) / BODY_REACH) * 0.7
          }

          for (const axis of [0, 1] as const) {
            const i = at + axis
            const push = axis === 0 ? pushX : pushY
            let velocity = speed[i] ?? 0
            velocity += (push - (shift[i] ?? 0) * SPRING) * pace
            velocity *= damping
            speed[i] = velocity
            shift[i] = Math.max(
              -FARTHEST,
              Math.min(FARTHEST, (shift[i] ?? 0) + velocity * pace)
            )
          }
        }

        const shiftX = shift[at] ?? 0
        const shiftY = shift[at + 1] ?? 0
        const vertex = point * STRIDE
        vertices[vertex] = restX + shiftX
        vertices[vertex + 1] = restY + shiftY
        vertices[vertex + 2] = Math.min(1, Math.hypot(shiftX, shiftY) / 200)
        vertices[vertex + 3] = line
      }
    }
  }
}
