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

export interface Floor extends AreaClaims {
  view: WindowView
  emptySpace: EmptySpace
  gaze: Point | null
}

export class DanceGround {
  readonly one: number
  readonly centre: Point
  readonly words: Point | null
  readonly king: Box | null
  readonly flat: number = 1
  readonly isTall: boolean
  private readonly left: number
  private readonly right: number
  private readonly top: number
  private readonly low: number

  constructor(floor: Floor, flight: Flight) {
    const { view } = floor
    this.words = lastWordsInWindow(floor, view)
    this.king = peopleBeside(floor, view)
    const area = this.king ? WHOLE_WINDOW : flyingAreaFor(floor, view)
    const wide = view.width * area.wide
    const high = view.height * area.high
    const middle = this.words || area.high < 1 ? area.y : 0.5
    this.one = Math.min(wide, high) / 2
    this.isTall = high > wide
    this.centre = { x: view.width * area.x, y: view.top + view.height * middle }
    this.left = this.centre.x - wide / 2
    this.right = this.centre.x + wide / 2
    this.top = this.centre.y - high / 2
    this.low = this.centre.y + high / 2
    if (!this.words) return
    const { flat, lower } = lapBelowTheHeader(this.one, middle, view, flight)
    this.flat = flat
    this.centre.y += lower
    this.top = view.top + HEADER_PX + flight.animalBody.unit * HEAD_UNITS
    this.low = view.top + view.height
  }

  outsidePx({ x, y }: Point): number {
    const across = Math.max(this.left - x, x - this.right, 0)
    const down = Math.max(this.top - y, y - this.low, 0)
    return Math.hypot(across, down)
  }

  isUnderTheHeader({ y }: Point): boolean {
    return this.words !== null && y < this.top
  }

  isOverTheKing({ x, y }: Point): boolean {
    const { king } = this
    if (!king) return false
    const isBeside = x > king.left && x < king.left + king.width
    return isBeside && y > king.top && y < king.top + king.height
  }

  edgeAheadPx({ x, y, heading }: Pose): number {
    const across = Math.cos(heading)
    const down = Math.sin(heading)
    const toSide = ((across > 0 ? this.right : this.left) - x) / across
    const toEnd = ((down > 0 ? this.low : this.top) - y) / down
    return Math.max(0, Math.min(toSide || 0, toEnd || 0))
  }
}

function lapBelowTheHeader(
  one: number,
  middle: number,
  { height }: WindowView,
  { animalBody, tightest }: Flight
): { flat: number; lower: number } {
  const words = height * middle
  const lapPx = LAP * one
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
