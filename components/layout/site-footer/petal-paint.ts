import { type Floor, placeOf, SHAPES } from './fallen'
import { type Flight, flightOf } from './flight'

/** The ink line, in half petals, and how dark the curled edge is. */
const LINE = 0.24
const THINNEST_LINE = 1.3
const CURL = 0.62

/**
 * Draws petals on a canvas that lies over the whole box. A petal at the end of
 * its way and one that lies are the same strokes in the same place, so the
 * floor can take it over from the air without a pixel changing.
 */
export function petalPainter(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const looks = SHAPES.map(({ whole, curl }) => ({
    whole: new Path2D(whole),
    curl: new Path2D(curl),
  }))
  const style = getComputedStyle(canvas)
  const paper = style.getPropertyValue('--color-paper')
  const ink = style.getPropertyValue('--color-background')

  const draw = (petal: number, floor: Floor, flight: Flight) => {
    const { x, y, size, turn, shape, light } = placeOf(petal, floor)
    const look = looks[shape]
    if (!look) return
    const { width, height } = canvas
    const half = (size * width) / 2
    const ground = floor.horizon + (1 - floor.horizon) * y
    pen.setTransform(
      1,
      0,
      0,
      1,
      (x + flight.aside) * width,
      ground * height - flight.up * width
    )
    pen.rotate(turn)
    pen.transform(...flight.lean, 0, 0)
    pen.scale(half, half)
    pen.globalAlpha = 1
    pen.lineWidth = Math.max(LINE, THINNEST_LINE / half)
    pen.strokeStyle = ink
    pen.stroke(look.whole)
    pen.fillStyle = paper
    pen.fill(look.whole)
    pen.fillStyle = ink
    pen.globalAlpha = CURL
    pen.fill(look.curl)
    pen.globalAlpha = 1 - light * flight.lit
    pen.fill(look.whole)
  }

  return {
    falling: (petal: number, share: number, floor: Floor) =>
      draw(petal, floor, flightOf(petal, share, floor.drop)),
    lying: (petal: number, floor: Floor) =>
      draw(petal, floor, flightOf(petal, 1, floor.drop)),
    clear() {
      pen.resetTransform()
      pen.clearRect(0, 0, canvas.width, canvas.height)
    },
  }
}
