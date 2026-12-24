import { lerp } from '@/utils/math'

export interface Point {
  x: number
  y: number
}

/** A straight piece of a path, in pixels. */
export interface Piece {
  from: Point
  to: Point
}

export const lengthOf = ({ from, to }: Piece) =>
  Math.hypot(to.x - from.x, to.y - from.y)

export const pathLength = (path: readonly Piece[]) =>
  path.reduce((sum, piece) => sum + lengthOf(piece), 0)

const along = ({ from, to }: Piece, share: number): Point => ({
  x: lerp(from.x, to.x, share),
  y: lerp(from.y, to.y, share),
})

/** Pixels between two reports above which a gentle bend is rounded. */
const LONG = 14
const BEND_PARTS = 4
const SHORTEST = 1e-6
/** Cosine of the sharpest turn that still counts as a bend. */
const SHARPEST = 0.5

function cut(path: readonly Piece[], start: number, end: number): Piece[] {
  let done = 0
  return path.flatMap((piece) => {
    const length = lengthOf(piece)
    const first = Math.max(0, start - done)
    const last = Math.min(length, end - done)
    done += length
    if (last - first < SHORTEST) return []
    const from = along(piece, first / length)
    return [{ from, to: along(piece, last / length) }]
  })
}

/**
 * Cuts a path into `count` runs of the same length. Every pixel of it lands in
 * exactly one run, so the water is pressed along the whole path.
 */
export function shareOut(path: readonly Piece[], count: number): Piece[][] {
  const each = pathLength(path) / count
  return Array.from({ length: count }, (_, run) => {
    const isLast = run === count - 1
    return cut(
      path,
      run * each,
      isLast ? Number.POSITIVE_INFINITY : (run + 1) * each
    )
  })
}

const isBend = (before: Point, after: Point) =>
  before.x * after.x + before.y * after.y > SHARPEST

function curve(from: Point, middle: Point, to: Point): Piece[] {
  let last = from
  return Array.from({ length: BEND_PARTS }, (_, part) => {
    const share = (part + 1) / BEND_PARTS
    const next = along(
      {
        from: along({ from, to: middle }, share),
        to: along({ from: middle, to }, share),
      },
      share
    )
    const piece = { from: last, to: next }
    last = next
    return piece
  })
}

/**
 * One fingertip. It collects where the finger went since the last frame and
 * always ends exactly at the finger, so nothing trails behind it.
 */
export class Finger {
  at: Point | null = null
  /** Pixels a second, evened out over a few frames. */
  speed = 0
  private path: Piece[] = []
  private way: Point | null = null

  moveTo(to: Point) {
    const from = this.at
    this.at = to
    if (!from) return
    const piece = { from, to }
    const length = lengthOf(piece)
    if (length === 0) return
    this.path.push(...this.rounded(piece, length))
  }

  lift() {
    this.at = null
    this.way = null
  }

  /** The path since the last call. */
  take(seconds: number): Piece[] {
    const { path } = this
    this.path = []
    const now = pathLength(path) / seconds
    this.speed += (now - this.speed) * (1 - Math.exp(-seconds / 0.045))
    if (this.speed < 1) this.speed = 0
    return path
  }

  /** Mice report too rarely for a fast circle, so it is bent back to round. */
  private rounded(piece: Piece, length: number): Piece[] {
    const { from, to } = piece
    const before = this.way
    const way = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    this.way = way
    if (!before || length < LONG || !isBend(before, way)) return [piece]
    const middle = {
      x: from.x + (before.x + way.x) * 0.25 * length,
      y: from.y + (before.y + way.y) * 0.25 * length,
    }
    return curve(from, middle, to)
  }
}
