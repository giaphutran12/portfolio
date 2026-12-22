import { Noise } from './noise'

const LINE_GAP = 10
const POINT_GAP = 32
const OVERSCAN = 100
const WAVE_X = 64
const WAVE_Y = 40
const STROKE = 'rgba(200, 169, 126, 0.2)'
const CURSOR_RADIUS = 220
const CURSOR_PUSH = 46
const LONGEST_FRAME = 50

export interface FieldSize {
  width: number
  height: number
  ratio: number
}

type FieldContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** The flowing gold lines. Runs in a worker, or on the page as one still frame. */
export class GoldField {
  private noise = new Noise(Math.random())
  private cursor: { x: number; y: number } | null = null
  private eased = { x: 0, y: 0 }
  private size: FieldSize = { width: 0, height: 0, ratio: 1 }
  private time = 0
  private last = 0
  private context: FieldContext

  constructor(context: FieldContext) {
    this.context = context
  }

  resize(size: FieldSize) {
    const { canvas } = this.context
    this.size = size
    canvas.width = Math.round(size.width * size.ratio)
    canvas.height = Math.round(size.height * size.ratio)
    this.context.setTransform(size.ratio, 0, 0, size.ratio, 0, 0)
    this.draw()
  }

  point(x: number, y: number) {
    if (!this.cursor) this.eased = { x, y }
    this.cursor = { x, y }
  }

  resume(now: number) {
    this.last = now
  }

  step(now: number) {
    this.time += Math.min(now - this.last, LONGEST_FRAME)
    this.last = now
    if (this.cursor) {
      this.eased.x += (this.cursor.x - this.eased.x) * 0.08
      this.eased.y += (this.cursor.y - this.eased.y) * 0.08
    }
    this.draw()
  }

  private draw() {
    const { context } = this
    const { width, height } = this.size
    const lines = Math.ceil((width + OVERSCAN * 2) / LINE_GAP)
    const points = Math.ceil((height + OVERSCAN * 2) / POINT_GAP)

    context.clearRect(0, 0, width, height)
    context.strokeStyle = STROKE
    context.lineWidth = 1

    for (let line = 0; line <= lines; line++) {
      const baseX = line * LINE_GAP - OVERSCAN
      let previous = this.place(baseX, -OVERSCAN)
      context.beginPath()
      context.moveTo(previous.x, previous.y)

      for (let index = 1; index <= points; index++) {
        const next = this.place(baseX, index * POINT_GAP - OVERSCAN)
        context.quadraticCurveTo(
          previous.x,
          previous.y,
          (previous.x + next.x) / 2,
          (previous.y + next.y) / 2
        )
        previous = next
      }
      context.stroke()
    }
  }

  private place(baseX: number, baseY: number) {
    const angle =
      this.noise.perlin2(
        (baseX + this.time * 0.0125) * 0.002,
        (baseY + this.time * 0.005) * 0.0015
      ) * 20
    const x = baseX + Math.cos(angle) * WAVE_X
    const y = baseY + Math.sin(angle) * WAVE_Y
    if (!this.cursor) return { x, y }

    const dx = x - this.eased.x
    const dy = y - this.eased.y
    const distance = Math.hypot(dx, dy)
    if (distance >= CURSOR_RADIUS || distance === 0) return { x, y }

    const push = (1 - distance / CURSOR_RADIUS) ** 2 * CURSOR_PUSH
    return { x: x + (dx / distance) * push, y: y + (dy / distance) * push }
  }
}
