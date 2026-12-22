import { STRIDE, type Wireframe } from './wireframe'

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

// Thin lines are cheap to draw on the CPU. Asking for a GPU canvas instead made
// the whole page wait on machines with a slow or missing graphics chip.
export const SOFTWARE_DRAWING = { willReadFrequently: true } as const

/** The wireframe without WebGL: same shapes, no smoke. */
export function paintPlain(context: Context, wireframe: Wireframe) {
  const { vertices, lines, pointsPerLine } = wireframe
  context.clearRect(0, 0, context.canvas.width, context.canvas.height)
  context.strokeStyle = 'rgba(200, 169, 126, 0.32)'
  context.lineWidth = 1

  for (let line = 0; line < lines; line++) {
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
