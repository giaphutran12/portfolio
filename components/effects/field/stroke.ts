export interface Point {
  x: number
  y: number
}

/** A straight piece of a path, in pixels. */
export interface Piece {
  from: Point
  to: Point
}

const lengthOf = ({ from, to }: Piece) =>
  Math.hypot(to.x - from.x, to.y - from.y)

const along = ({ from, to }: Piece, share: number): Point => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
})

/** Pixels between two reports above which a gentle bend is rounded. */
const LONG = 14
const BEND_PARTS = 4
/** Cosine of the sharpest turn that still counts as a bend. */
const SHARPEST = 0.5

/**
 * Cuts a path into `count` runs of the same length. Every pixel of it lands in
 * exactly one run, so the water is pressed along the whole path.
 */
export function shareOut(path: readonly Piece[], count: number): Piece[][] {
  const runs: Piece[][] = Array.from({ length: count }, () => [])
  const total = path.reduce((sum, piece) => sum + lengthOf(piece), 0)
  if (total === 0 || count === 0) return runs
  const each = total / count
  let done = 0
  for (const piece of path) {
    const length = lengthOf(piece)
    if (length === 0) continue
    let start = 0
    while (start < length - 1e-6) {
      const run = Math.min(count - 1, Math.floor((done + start) / each + 1e-6))
      const end =
        run === count - 1 ? length : Math.min(length, (run + 1) * each - done)
      runs[run]?.push({
        from: along(piece, start / length),
        to: along(piece, end / length),
      })
      start = end
    }
    done += length
  }
  return runs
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
  way: Point | null = null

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
    const now = path.reduce((sum, piece) => sum + lengthOf(piece), 0) / seconds
    this.speed += (now - this.speed) * (1 - Math.exp(-seconds / 0.045))
    if (this.speed < 1) this.speed = 0
    return path
  }

  /** Mice report too rarely for a fast circle, so it is bent back to round. */
  private rounded(piece: Piece, length: number): Piece[] {
    const { from, to } = piece
    const { way } = this
    const dx = (to.x - from.x) / length
    const dy = (to.y - from.y) / length
    this.way = { x: dx, y: dy }
    const isBend = way && way.x * dx + way.y * dy > SHARPEST
    if (!isBend || length < LONG) return [piece]
    const middle = {
      x: from.x + (way.x + dx) * 0.25 * length,
      y: from.y + (way.y + dy) * 0.25 * length,
    }
    const pieces: Piece[] = []
    let last = from
    for (let part = 1; part <= BEND_PARTS; part++) {
      const t = part / BEND_PARTS
      const next =
        part === BEND_PARTS
          ? to
          : along(
              {
                from: along({ from, to: middle }, t),
                to: along({ from: middle, to }, t),
              },
              t
            )
      pieces.push({ from: last, to: next })
      last = next
    }
    return pieces
  }
}
