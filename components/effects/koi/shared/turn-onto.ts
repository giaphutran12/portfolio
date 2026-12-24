import { clamp, mix, type Point } from './numbers'

/** Until it leans into a bend, a turn takes so much more room. */
const LEANS_IN = 1.35

/**
 * How far something turns to one side, on a circle, until a spot is straight
 * ahead of it. Endless when the spot lies inside the circle.
 */
function turnOnto(
  spot: Point,
  side: 1 | -1,
  { x, y, heading, radiusPx }: Point & { heading: number; radiusPx: number }
): number {
  const dx = spot.x - (x - Math.sin(heading) * radiusPx * side)
  const dy = spot.y - (y + Math.cos(heading) * radiusPx * side)
  const distancePx = Math.hypot(dx, dy)
  if (distancePx <= radiusPx) return Number.POSITIVE_INFINITY
  const end = Math.atan2(dy, dx) + side * Math.asin(radiusPx / distancePx)
  const turn = ((end - heading) * side) % (Math.PI * 2)
  return turn < 0 ? turn + Math.PI * 2 : turn
}

/**
 * The shorter of the two turns, to the right above 0. `lean` is how far it is
 * in a bend already, from -1 on the left to 1 on the right.
 */
export function shorterTurnOnto(
  spot: Point,
  from: Point & { heading: number; radiusPx: number; lean: number }
): number {
  const room = (side: 1 | -1) => ({
    ...from,
    radiusPx: from.radiusPx * mix(LEANS_IN, 1, clamp(from.lean * side)),
  })
  const right = turnOnto(spot, 1, room(1))
  const left = turnOnto(spot, -1, room(-1))
  return right < left ? right : -left
}

/**
 * Where it goes from a spot that no turn can reach yet: straight on while there
 * is room before it, and else toward the middle of the window.
 */
export function wayPast(
  { x, y, heading }: Point & { heading: number },
  { width, height, top }: { width: number; height: number; top: number },
  roomPx: number
): number {
  const aheadX = x + Math.cos(heading) * roomPx
  const aheadY = y + Math.sin(heading) * roomPx - top
  const hasRoom =
    clamp(aheadX, roomPx, width - roomPx) === aheadX &&
    clamp(aheadY, roomPx, height - roomPx) === aheadY
  return hasRoom ? heading : Math.atan2(top + height / 2 - y, width / 2 - x)
}
