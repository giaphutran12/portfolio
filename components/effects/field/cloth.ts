import { Field, type Frame } from './field'
import type { Pusher } from './wireframe'
import { CLOTH_LINES, STRIDE, Wireframe } from './wireframe'

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const FRAME_GAP_MS = 28
const FRESH_MS = 1200
const STALE_STRENGTH = 0.35

// Thin lines are cheap to draw on the CPU. Asking for a GPU canvas instead made
// the whole page wait on machines with a slow or missing graphics chip.
export const SOFTWARE_DRAWING = { willReadFrequently: true } as const

/** The gold lines without WebGL: same shapes, no smoke. */
export class Cloth extends Field {
  readonly name = 'plain'
  private context: Context

  constructor(context: Context, seed: number) {
    super(new Wireframe(CLOTH_LINES, seed))
    this.context = context
  }

  protected override fit() {
    const { width, height, ratio } = this.size
    this.context.canvas.width = Math.round(width * ratio)
    this.context.canvas.height = Math.round(height * ratio)
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0)
  }

  protected override isTooSoon({ elapsedMs }: Frame) {
    return elapsedMs < FRAME_GAP_MS
  }

  protected override draw({ now, stepMs }: Frame) {
    this.wireframe.step(stepMs, this.pusherAt(now), this.takeScroll())
    this.paint()
  }

  /** Without graphics the finger pushes the lines themselves, as cloth. */
  private pusherAt(now: number): Pusher | null {
    const { at } = this.finger
    const from = this.finger.take(1 / 60)[0]?.from ?? at
    if (!(at && from)) return null
    const strength = now - this.touchedAt < FRESH_MS ? 1 : STALE_STRENGTH
    return { ...at, vx: at.x - from.x, vy: at.y - from.y, strength }
  }

  protected override paint() {
    const { context, wireframe } = this
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    context.strokeStyle = 'rgba(200, 169, 126, 0.32)'
    context.lineWidth = 1
    for (let line = 0; line < wireframe.lines; line++) this.paintLine(line)
  }

  private paintLine(line: number) {
    const { context, wireframe } = this
    const { vertices, pointsPerLine } = wireframe
    const first = line * pointsPerLine * STRIDE
    let x = vertices[first] ?? 0
    let y = vertices[first + 1] ?? 0
    context.beginPath()
    context.moveTo(x, y)
    for (let index = 1; index < pointsPerLine; index++) {
      const at = first + index * STRIDE
      const nextX = vertices[at] ?? 0
      const nextY = vertices[at + 1] ?? 0
      context.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2)
      x = nextX
      y = nextY
    }
    context.stroke()
  }
}
