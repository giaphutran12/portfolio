import type { SpinePoint } from '@/components/effects/koi/body/animal-body'
import { clamp, mix, type Point } from '@/components/effects/koi/shared/numbers'

/** One place the head has been. The body comes through the same place. */
export interface TrackPoint extends Point {
  z: number
  roll: number
  perspective: number
}

export const STRIDE_PX = 6
const MOST_POINTS = 1400

/** Where the neck has flown, in even strides, so distance along it is true. */
export class FlownTrack {
  points: TrackPoint[] = []
  /** Distance flown since the last written step. */
  private pxSinceLastPoint = 0

  /** Begins as the line a body lies on right now. */
  begin(spine: readonly SpinePoint[], turns: number) {
    this.points = []
    this.pxSinceLastPoint = 0
    let far = 0
    let next = 0
    for (const [i, b] of spine.entries()) {
      const a = spine[i - 1]
      if (!a) continue
      const gap = Math.hypot(b.x - a.x, b.y - a.y)
      while (next <= far + gap && gap > 0) {
        const point = blendPoints(a, b, (next - far) / gap)
        this.points.push({ ...point, roll: point.roll - turns })
        next += STRIDE_PX
      }
      far += gap
    }
  }

  extend(to: TrackPoint, far: number) {
    const { points } = this
    const [head] = points
    if (!head) return
    const now = {
      ...to,
      perspective: mix(head.perspective, to.perspective, 0.06),
    }
    const was = { ...head }
    const start = this.pxSinceLastPoint
    const end = start + far
    for (let at = STRIDE_PX; at <= end; at += STRIDE_PX) {
      const share = far > 0 ? clamp((at - start) / far) : 1
      Object.assign(head, blendPoints(was, now, share))
      points.splice(1, 0, { ...head })
    }
    Object.assign(head, now)
    this.pxSinceLastPoint = end % STRIDE_PX
    if (points.length > MOST_POINTS) points.length = MOST_POINTS
  }

  at(far: number): TrackPoint {
    const { points, pxSinceLastPoint } = this
    const isBeforeLastPoint = far <= pxSinceLastPoint
    const place = isBeforeLastPoint
      ? far / (pxSinceLastPoint || 1)
      : (far - pxSinceLastPoint) / STRIDE_PX + 1
    const i = Math.min(points.length - 2, Math.floor(place))
    const from = points[i]
    const to = points[i + 1]
    if (!(from && to)) return points[0] ?? NOWHERE
    return blendPoints(from, to, Math.min(1, place - i))
  }

  /** The same place with its corners cut, looking so far to either side. */
  smoothedAt(far: number, reachPx: number): TrackPoint {
    const here = this.at(far)
    if (reachPx < 1) return here
    const a = this.at(far - reachPx)
    const b = this.at(far - reachPx / 2)
    const c = this.at(far + reachPx / 2)
    const d = this.at(far + reachPx)
    return {
      ...here,
      x: (a.x + d.x + 2 * (b.x + here.x + c.x)) / 8,
      y: (a.y + d.y + 2 * (b.y + here.y + c.y)) / 8,
    }
  }

  shift(dx: number, dy: number) {
    for (const point of this.points) {
      point.x += dx
      point.y += dy
    }
  }

  shiftRoll(by: number) {
    for (const point of this.points) point.roll += by
  }

  shiftHeight(by: number) {
    for (const point of this.points) point.z += by
  }

  lowestWithin(far: number): number {
    const laid = this.points.slice(0, Math.ceil(far / STRIDE_PX))
    return Math.min(...laid.map(({ z }) => z))
  }

  scalePerspective(by: number) {
    for (const point of this.points) point.perspective *= by
  }

  /** Every place looks as big as the part of the body that lies there. */
  takePerspectiveOf(spine: readonly SpinePoint[], spans: Float64Array) {
    let i = 0
    for (const [k, point] of this.points.entries()) {
      const far = this.pxSinceLastPoint + (k - 1) * STRIDE_PX
      while (i < spine.length - 2 && (spans[i + 1] ?? 0) < far) i++
      const start = spans[i] ?? 0
      const gap = (spans[i + 1] ?? 0) - start
      point.perspective = mix(
        spine[i]?.perspective ?? 1,
        spine[i + 1]?.perspective ?? 1,
        gap > 0 ? clamp((far - start) / gap) : 0
      )
    }
  }
}

const NOWHERE: TrackPoint = { x: 0, y: 0, z: 0, roll: 0, perspective: 1 }

const blendPoints = (
  a: TrackPoint,
  b: TrackPoint,
  share: number
): TrackPoint => ({
  x: mix(a.x, b.x, share),
  y: mix(a.y, b.y, share),
  z: mix(a.z, b.z, share),
  roll: mix(a.roll, b.roll, share),
  perspective: mix(a.perspective, b.perspective, share),
})
