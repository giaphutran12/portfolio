import { type Fallen, type Floor, placeOf, SHAPES } from './fallen'
import { type Flight, flightOf } from './flight'

/** The ink line, in half petals, and how dark the curled edge is. */
const LINE = 0.24
const THINNEST_LINE = 1.3
const CURL = 0.62

/** Draws petals on a canvas that lies over the whole box. */
export class PetalPainter {
  private readonly looks = SHAPES.map(({ whole, curl }) => ({
    whole: new Path2D(whole),
    curl: new Path2D(curl),
  }))

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly pen: CanvasRenderingContext2D,
    private readonly paper: string,
    private readonly ink: string
  ) {}

  static on(canvas: HTMLCanvasElement): PetalPainter | null {
    const pen = canvas.getContext('2d')
    if (!pen) return null
    const style = getComputedStyle(canvas)
    return new PetalPainter(
      canvas,
      pen,
      style.getPropertyValue('--color-paper'),
      style.getPropertyValue('--color-background')
    )
  }

  /**
   * A petal after a share of its way. At the end of it, 1, it lies: the same
   * strokes in the same place, so the floor can take it over from the air
   * without a pixel changing.
   */
  draw(petal: number, share: number, floor: Floor) {
    const place = placeOf(petal, floor)
    const flight = flightOf(petal, share, floor.drop)
    const look = this.looks[place.shape]
    if (!look) return
    this.holdPen(place, flight, floor)
    this.outline(look.whole, (place.size * this.canvas.width) / 2)
    this.fill(look.whole, this.paper, 1)
    this.fill(look.curl, this.ink, CURL)
    this.fill(look.whole, this.ink, 1 - place.light * flight.lit)
  }

  clear() {
    this.pen.resetTransform()
    this.pen.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  /** From here on one is half a petal, and 0 0 is its middle. */
  private holdPen({ x, y, size, turn }: Fallen, flight: Flight, floor: Floor) {
    const { pen } = this
    const { width, height } = this.canvas
    const ground = floor.horizon + (1 - floor.horizon) * y
    const left = (x + flight.aside) * width
    pen.setTransform(1, 0, 0, 1, left, ground * height - flight.up * width)
    pen.rotate(turn)
    pen.transform(...flight.lean, 0, 0)
    pen.scale((size * width) / 2, (size * width) / 2)
  }

  private outline(shape: Path2D, halfWidth: number) {
    this.pen.globalAlpha = 1
    this.pen.lineWidth = Math.max(LINE, THINNEST_LINE / halfWidth)
    this.pen.strokeStyle = this.ink
    this.pen.stroke(shape)
  }

  private fill(shape: Path2D, colour: string, alpha: number) {
    this.pen.globalAlpha = alpha
    this.pen.fillStyle = colour
    this.pen.fill(shape)
  }
}
