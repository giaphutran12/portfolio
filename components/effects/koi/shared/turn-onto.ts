import { clamp, mix, type Point } from './numbers'

const LEANS_IN = 1.35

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
