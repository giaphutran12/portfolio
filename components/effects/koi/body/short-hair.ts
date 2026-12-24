import { clamp, type Point } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { carryPoint, directionAlong } from './along-line'
import type { AnimalBody } from './animal-body'

/** What a full wind does to the short hair of the head and of the body. */
const HEAD_BLOWS = 0.32
const FUR_BLOWS = 0.75

/** Sideways lean of the hair at one place of the body, and its speed. */
interface Lean extends Point {
  at: number
  pace: number
}

const sideways = (push: Point, way: Point) => push.x * way.y - push.y * way.x

/** The short strokes on head and body. They trail behind it like a flag. */
export class ShortHair {
  isFresh = true
  readonly leans: Lean[]
  private readonly lateHead: Point = { x: 0, y: 0 }

  constructor(places: number) {
    const upright = { at: 0, pace: 0, x: 0, y: 0 }
    this.leans = Array.from({ length: places }, () => ({ ...upright }))
  }

  follow(seconds: number, body: AnimalBody, wind: number) {
    if (this.isFresh) this.settle(body)
    body.head.late = this.trailOfHead(seconds, body, wind)
    this.bendFur(seconds, body, wind)
  }

  private settle({ head, spine }: AnimalBody) {
    const [x, y] = head.frame.at
    Object.assign(this.lateHead, { x, y })
    for (const [i, hair] of this.leans.entries()) {
      const { x, y } = spine[i] ?? hair
      Object.assign(hair, { x, y })
    }
    this.isFresh = false
  }

  private trailOfHead(
    seconds: number,
    { head, unit, windField }: AnimalBody,
    wind: number
  ): Vec {
    const { lateHead } = this
    const [x, y] = head.frame.at
    const pull = 1 - Math.exp(-seconds * 7)
    lateHead.x += (x - lateHead.x) * pull
    lateHead.y += (y - lateHead.y) * pull
    const reach = unit * 2.6
    const air = windField.at(x, y)
    return [
      clamp((lateHead.x - x) / reach + air.x * wind * HEAD_BLOWS, -0.6, 0.6),
      clamp((lateHead.y - y) / reach + air.y * wind * HEAD_BLOWS, -0.6, 0.6),
      0,
    ]
  }

  private bendFur(
    seconds: number,
    { spine, windField }: AnimalBody,
    wind: number
  ) {
    for (const [i, hair] of this.leans.entries()) {
      const spot = spine[i]
      if (!spot) continue
      const way = directionAlong(spine, i)
      const moved = { x: spot.x - hair.x, y: spot.y - hair.y }
      const speed = sideways(moved, way) / Math.max(seconds, 1e-3)
      const blown = sideways(windField.at(spot.x, spot.y), way) * wind
      const wanted = clamp(-speed / 260 + blown * FUR_BLOWS, -0.9, 0.9)
      hair.x = spot.x
      hair.y = spot.y
      hair.pace += ((wanted - hair.at) * 130 - hair.pace * 9) * seconds
      hair.at = clamp(hair.at + hair.pace * seconds, -1.2, 1.2)
    }
  }

  carry(by: number, dx: number, dy: number) {
    for (const spot of [this.lateHead, ...this.leans]) {
      carryPoint(spot, by, dx, dy)
    }
  }
}
