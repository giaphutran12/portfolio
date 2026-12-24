import { rowBefore } from '@/components/effects/koi/body/along-line'
import type { Shot } from '@/components/effects/koi/shared/camera-shot'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import { SHEET } from './fall-drawing'
import type { FallPath } from './fall-path'
import { easeBetween, headDistanceAt, lengthAt, unitAt } from './fall-story'

export interface WindowSize {
  width: number
  height: number
}

const SHOTS = 240
const FOOT = 2024
/** The bar of the page lies over the top of the window, in pixels. */
const HEADER = 72

/** Where a spot of the sheet is in the window. */
export const inWindow = (
  { x, y }: Point,
  shot: Shot,
  { width, height }: WindowSize
): Point => ({
  x: (x - shot.x) * shot.zoom + width / 2,
  y: (y - shot.y) * shot.zoom + height / 2,
})

/** The zoom at which the finished pose just fits a window. */
export function fitOf(width: number, height: number): number {
  return Math.min(width / (SHEET.width * 0.985), height / (SHEET.height * 1.02))
}

function boxOfAnimal(fallPath: FallPath, at: number) {
  const unit = unitAt(at)
  const head = headDistanceAt(fallPath, at)
  const long = lengthAt(fallPath, at) * unit
  const spots = Array.from({ length: 62 }, (_, i) => {
    const isHead = i < 2
    const spot = fallPath.read(
      i === 0 ? head + unit : head - ((i - 1) / 60) * long
    )
    return { ...spot, room: unit * spot.perspective * (isHead ? 2.3 : 1.2) }
  })
  return {
    left: Math.min(...spots.map(({ x, room }) => x - room)),
    right: Math.max(...spots.map(({ x, room }) => x + room)),
    high: Math.min(...spots.map(({ y, room }) => y - room)),
    low: Math.max(...spots.map(({ y, room }) => y + room)),
  }
}

function shotOfAnimal(fallPath: FallPath, at: number, view: WindowSize): Shot {
  const { left, right, high, low } = boxOfAnimal(fallPath, at)
  /** The foot of the fall stays in the window while he takes to it. */
  const lowest = mix(Math.max(low, FOOT), low, easeBetween(0.05, 0.15, at))
  return {
    x: (left + right) / 2,
    y: (high + lowest) / 2,
    zoom: Math.min(
      (view.width * 0.9) / Math.max(1, right - left),
      (view.height * 0.84) / Math.max(1, lowest - high)
    ),
  }
}

/** Around the finished pose the whole sheet is in the window. */
function towardSheet(shot: Shot, at: number, view: WindowSize): Shot {
  const share = easeBetween(0.6, 0.84, at) * (1 - easeBetween(0.93, 1, at))
  const full = fitOf(view.width, view.height)
  return {
    x: mix(shot.x, SHEET.width / 2, share),
    y: mix(shot.y, SHEET.height / 2, share),
    zoom: shot.zoom * (full / shot.zoom) ** share,
  }
}

/** Moves a shot just enough to keep the whole head well inside. */
function withHead(
  shot: Shot,
  at: number,
  fallPath: FallPath,
  view: WindowSize
): Shot {
  if (at > 0.95) return shot
  const unit = unitAt(at)
  const head = fallPath.read(headDistanceAt(fallPath, at) + unit * 0.8)
  const room =
    unit * head.perspective * rise(0.28, 0.42, at) * 1.1 +
    unit * head.perspective * 1.7
  const halfX = view.width / 2 / shot.zoom - room
  const halfY = view.height / 2 / shot.zoom - room
  const header = HEADER / shot.zoom
  return {
    x: clamp(shot.x, head.x - halfX, head.x + halfX),
    y: clamp(shot.y, head.y - halfY, head.y + halfY - header),
    zoom: shot.zoom,
  }
}

/** Takes the shake out of a row of shots. */
function steadied(shots: readonly Shot[], reach: number): Shot[] {
  return shots.map((_, i) => {
    const sum = { x: 0, y: 0, zoom: 0, weight: 0 }
    for (let k = -reach; k <= reach; k++) {
      const near = shots[clamp(i + k, 0, shots.length - 1)]
      if (!near) continue
      const weight = Math.cos((k / (reach + 1)) * (Math.PI / 2)) ** 2
      sum.x += near.x * weight
      sum.y += near.y * weight
      sum.zoom += Math.log(near.zoom) * weight
      sum.weight += weight
    }
    return {
      x: sum.x / sum.weight,
      y: sum.y / sum.weight,
      zoom: Math.exp(sum.zoom / sum.weight),
    }
  })
}

/** One shot for every moment of the story, for a window of this size. */
export function planShots(fallPath: FallPath, view: WindowSize): Shot[] {
  const planned = Array.from({ length: SHOTS + 1 }, (_, i) =>
    towardSheet(shotOfAnimal(fallPath, i / SHOTS, view), i / SHOTS, view)
  )
  let shots = steadied(planned, 14)
  for (let round = 0; round < 4; round++) {
    const moved = shots.map((shot, i) =>
      withHead(shot, i / SHOTS, fallPath, view)
    )
    shots = steadied(moved, 5)
  }
  return shots
}

/** The shot at a moment of the story, between the two that were planned. */
export function shotBetween(shots: readonly Shot[], at: number): Shot | null {
  const [i, share] = rowBefore(SHOTS + 1, at)
  const [from, to] = [shots[i], shots[i + 1]]
  if (!(from && to)) return null
  return {
    x: mix(from.x, to.x, share),
    y: mix(from.y, to.y, share),
    zoom: from.zoom * (to.zoom / from.zoom) ** share,
  }
}
