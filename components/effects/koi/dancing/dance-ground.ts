import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import type { Flight } from '@/components/effects/koi/flying/flight'
import {
  type AreaClaims,
  flyingAreaFor,
  lastWordsInWindow,
  peopleBeside,
  WHOLE_WINDOW,
} from '@/components/effects/koi/flying/flying-area'
import type { Pose } from '@/components/effects/koi/motion/shortest-turn-path'
import type { Box } from '@/components/effects/koi/shared/box'
import type { Point } from '@/components/effects/koi/shared/numbers'
import {
  HEADER_PX,
  type WindowView,
} from '@/components/effects/koi/shared/window-view'

const HEAD_UNITS = 2.1
export const LAP = 0.9
export const LOBE = 0.55
const LONG_LAP = LOBE * (1 + Math.SQRT2)

export interface Floor extends AreaClaims {
  view: WindowView
  emptySpace: EmptySpace
  gaze: Point | null
}

interface Edges {
  left: number
  right: number
  top: number
  low: number
}

export class DanceGround {
  readonly one: number
  readonly centre: Point
  readonly words: Point | null
  readonly king: Box | null
  readonly flat: number = 1
  readonly isTall: boolean
  private readonly edges: Edges
  private readonly inSight: Edges

  constructor(floor: Floor, flight: Flight) {
    const { view } = floor
    this.words = lastWordsInWindow(floor, view)
    this.king = peopleBeside(floor, view)
    const area = this.king ? WHOLE_WINDOW : flyingAreaFor(floor, view)
    const wide = view.width * area.wide
    const high = view.height * area.high
    const middle = this.words || area.high < 1 ? area.y : 0.5
    const longLap = this.words ? LONG_LAP : 1
    this.one = Math.min(wide, high, Math.max(wide, high) / longLap) / 2
    this.isTall = high > wide
    this.centre = { x: view.width * area.x, y: view.top + view.height * middle }
    this.inSight = edgesInSight(view, flight.animalBody.unit * HEAD_UNITS)
    this.edges =
      area === WHOLE_WINDOW ? this.inSight : edgesOf(this.centre, wide, high)
    if (!this.words) return
    const { flat, lower } = lapBelowTheHeader(this.one, middle, view, flight)
    this.flat = flat
    this.centre.y += lower
    this.edges.top = this.inSight.top
    this.edges.low = view.top + view.height
  }

  outsidePx(spot: Point): number {
    return pxOutside(spot, this.edges)
  }

  hidesTheHead(spot: Point): boolean {
    return pxOutside(spot, this.inSight) > 0
  }

  isUnderTheHeader({ y }: Point): boolean {
    return this.words !== null && y < this.edges.top
  }

  isOverTheKing(spot: Point): boolean {
    return isOver(spot, this.king)
  }

  entranceOf(spots: readonly Point[]): string | null {
    const { edges, inSight } = this
    if (edges !== inSight) return null
    const into = spots.findIndex(
      (spot, i) => this.outsidePx(spot) === 0 && this.isOutside(spots[i - 1])
    )
    const from = spots[into - 1]
    if (!from) return null
    const across = placeAlong(from.x, edges.left, edges.right)
    const down = placeAlong(from.y, edges.top, edges.low)
    return `${across} ${down}`
  }

  private isOutside(spot: Point | undefined): boolean {
    return spot !== undefined && this.outsidePx(spot) > 0
  }

  edgeAheadPx({ x, y, heading }: Pose): number {
    const across = Math.cos(heading)
    const down = Math.sin(heading)
    const toSide =
      ((across > 0 ? this.edges.right : this.edges.left) - x) / across
    const toEnd = ((down > 0 ? this.edges.low : this.edges.top) - y) / down
    return Math.max(0, Math.min(toSide || 0, toEnd || 0))
  }
}

function placeAlong(at: number, from: number, to: number): string {
  if (at < from) return 'before'
  if (at > to) return 'after'
  return `third ${Math.floor((3 * (at - from)) / (to - from))}`
}

export function isOver({ x, y }: Point, box: Box | null): boolean {
  if (!box) return false
  const isBeside = x > box.left && x < box.left + box.width
  return isBeside && y > box.top && y < box.top + box.height
}

const edgesInSight = (
  { width, height, top }: WindowView,
  headPx: number
): Edges => ({
  left: headPx,
  right: width - headPx,
  top: top + HEADER_PX + headPx,
  low: top + height - headPx,
})

const edgesOf = ({ x, y }: Point, wide: number, high: number): Edges => ({
  left: x - wide / 2,
  right: x + wide / 2,
  top: y - high / 2,
  low: y + high / 2,
})

function pxOutside({ x, y }: Point, { left, right, top, low }: Edges): number {
  return Math.hypot(
    Math.max(left - x, x - right, 0),
    Math.max(top - y, y - low, 0)
  )
}

function lapBelowTheHeader(
  one: number,
  middle: number,
  { width, height }: WindowView,
  { animalBody, tightest }: Flight
): { flat: number; lower: number } {
  const words = height * middle
  const lapPx = (height > width ? LONG_LAP : LAP) * one
  const headPx = animalBody.unit * HEAD_UNITS
  const roomAt = (centre: number) =>
    Math.min(centre - HEADER_PX, height - centre) - headPx
  const lack = Math.max(0, lapPx - roomAt(words))
  const toMiddle = Math.max(0, (HEADER_PX + height) / 2 - words)
  const lower = Math.min(lack, toMiddle, animalBody.unit)
  const least = (tightest * 2) / one
  const flat = Math.min(1, Math.max(least, roomAt(words + lower) / lapPx))
  return { flat, lower }
}
