import {
  clamp,
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { WindowView } from '@/components/effects/koi/shared/window-view'

/** Something on the page that people came to read or see, in page pixels. */
export interface OccupiedBox {
  left: number
  top: number
  width: number
  height: number
  isPicture: boolean
  /** People in a picture: nothing flies over them if it can help it. */
  isPeople?: boolean
}

const CELL = 20
/** The body is this wide on each side of its line, and a little shy. */
const BODY = 34
const SHY = 78
const LOOK_STEPS = 13
const LOOK_SECONDS = 0.1
/** It flies behind pictures, so those are only a small detour's worth. */
const PICTURE_COST = 0.2
const PEOPLE_COST = 5
const OUTSIDE_COST = 0.3
const OFFSETS = [
  0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2,
] as const

/** The bar of the page lies over the top of the window. */
const HEADER = 60
const EDGE = 90
const EDGE_COST = 6
/** The face is so far before the neck, which is the place that flies. */
const FACE = 56

/** 0 well inside the window, more and more the farther out of it. */
function beyond(
  { width, height, top }: WindowView,
  x: number,
  y: number
): number {
  const out = Math.max(
    EDGE - x,
    x - width + EDGE,
    top + EDGE + HEADER - y,
    y - top - height + EDGE
  )
  return clamp(out / (EDGE * 2)) * EDGE_COST
}

/** Knows which parts of the page are empty, and how to stay in them. */
export class EmptySpace {
  private cells = new Float32Array(0)
  private wide = 0
  private high = 0
  private last = 0;

  /** Takes note of everything on the page, a few things at a time. */
  *lay(
    width: number,
    height: number,
    taken: readonly OccupiedBox[]
  ): Generator<void> {
    this.wide = Math.ceil(width / CELL)
    this.high = Math.ceil(height / CELL)
    this.cells = new Float32Array(this.wide * this.high)
    for (const [i, box] of taken.entries()) {
      this.mark(box)
      if (i % 24 === 23) yield
    }
  }

  private mark({ left, top, width, height, isPicture, isPeople }: OccupiedBox) {
    const reach = isPicture ? 0 : SHY
    const from = (value: number) => Math.max(0, Math.floor(value / CELL))
    const right = Math.min(this.wide - 1, from(left + width + reach))
    const low = Math.min(this.high - 1, from(top + height + reach))
    for (let j = from(top - reach); j <= low; j++) {
      for (let i = from(left - reach); i <= right; i++) {
        const x = (i + 0.5) * CELL
        const y = (j + 0.5) * CELL
        const dx = Math.max(left - x, x - left - width, 0)
        const dy = Math.max(top - y, y - top - height, 0)
        const far = Math.hypot(dx, dy)
        const cost = isPicture
          ? PICTURE_COST
          : clamp(1 - (far - BODY) / (SHY - BODY)) *
            (isPeople ? PEOPLE_COST : 1)
        const at = j * this.wide + i
        this.cells[at] = Math.max(this.cells[at] ?? 0, cost)
      }
    }
  }

  /** 0 is empty paper, 1 is on top of words. */
  costAt(x: number, y: number): number {
    const i = Math.floor(x / CELL)
    const j = Math.floor(y / CELL)
    if (i < 0 || i >= this.wide) return OUTSIDE_COST
    return this.cells[j * this.wide + i] ?? 0
  }

  /** What it costs to fly along a line of spots. */
  costAlong(spots: readonly Point[]): number {
    let sum = 0
    let count = 0
    for (let i = 1; i < spots.length; i++) {
      const from = spots[i - 1]
      const to = spots[i]
      if (!(from && to)) continue
      const steps = Math.ceil(
        Math.hypot(to.x - from.x, to.y - from.y) / (CELL * 1.5)
      )
      for (let step = 0; step < steps; step++) {
        const share = step / steps
        sum += this.costAt(
          from.x + (to.x - from.x) * share,
          from.y + (to.y - from.y) * share
        )
        count += 1
      }
    }
    return count > 0 ? sum / count : 0
  }

  /**
   * The heading closest to the wish that keeps to empty paper, for something
   * that can only turn `turn` radians a second.
   */
  steer(
    from: Point & { heading: number; speed: number },
    wish: number,
    turn: number,
    view?: WindowView
  ): number {
    let best = wish
    let least = Number.POSITIVE_INFINITY
    for (const offset of OFFSETS) {
      const aim = wish + offset
      let { x, y, heading } = from
      let cost = (1 - Math.cos(offset)) * 1.5
      cost += Math.abs(turnBetween(this.last, aim)) * 0.12
      const step = from.speed * LOOK_SECONDS
      const most = turn * LOOK_SECONDS
      for (let i = 0; i < LOOK_STEPS; i++) {
        heading += clamp(turnBetween(heading, aim), -most, most)
        x += Math.cos(heading) * step
        y += Math.sin(heading) * step
        const worst = Math.max(
          this.costAt(x, y),
          view
            ? beyond(
                view,
                x + Math.cos(heading) * FACE,
                y + Math.sin(heading) * FACE
              )
            : 0
        )
        cost += worst * (0.62 - 0.03 * i)
      }
      if (cost < least) {
        least = cost
        best = aim
      }
    }
    this.last = best
    return best
  }
}
