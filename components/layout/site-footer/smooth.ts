import { NUMBERS } from './vector'

/** So many times finer than the net itself is what one sees of it. */
const FINER = 3

export const finely = (count: number) => (count - 1) * FINER + 1

type Four = [number, number, number, number]

/** A point of the fine line: four neighbours on the net, and how much of each. */
interface Blend {
  near: Four
  much: Four
}

/** A round curve through every point of a line, also at its two ends. */
function curveShares(t: number, isFirst: boolean, isLast: boolean): Four {
  const shares: Four = [
    ((2 - t) * t - 1) * t * 0.5,
    ((3 * t - 5) * t * t + 2) * 0.5,
    ((4 - 3 * t) * t + 1) * t * 0.5,
    (t - 1) * t * t * 0.5,
  ]
  if (isFirst) {
    shares[1] += shares[0] * 2
    shares[2] -= shares[0]
    shares[0] = 0
  }
  if (isLast) {
    shares[2] += shares[3] * 2
    shares[1] -= shares[3]
    shares[3] = 0
  }
  return shares.map(Math.fround) as Four
}

const blendsOf = (count: number): Blend[] =>
  Array.from({ length: finely(count) }, (_, i) => {
    const start = Math.min(Math.floor(i / FINER), count - 2)
    const point = (k: number) => Math.min(Math.max(start + k, 0), count - 1)
    return {
      near: [point(-1), point(0), point(1), point(2)],
      much: curveShares(i / FINER - start, start === 0, start === count - 2),
    }
  })

/** How far apart lines are in a net, and the points on a line, in numbers. */
interface Layout {
  line: number
  point: number
}

function smoothLines(
  lines: number,
  blends: readonly Blend[],
  source: Float32Array,
  from: Layout,
  target: Float32Array,
  to: Layout
) {
  for (let line = 0; line < lines; line++) {
    const start = line * from.line
    let next = line * to.line
    for (const { near, much } of blends) {
      for (let axis = 0; axis < NUMBERS; axis++) {
        const first = start + axis
        target[next + axis] =
          (source[first + near[0] * from.point] as number) * much[0] +
          (source[first + near[1] * from.point] as number) * much[1] +
          (source[first + near[2] * from.point] as number) * much[2] +
          (source[first + near[3] * from.point] as number) * much[3]
      }
      next += to.point
    }
  }
}

/** Makes a net of points, three numbers each, finer without a corner in it. */
export function smoother(across: number, down: number) {
  const wide = finely(across)
  const sideways = blendsOf(across)
  const downwards = blendsOf(down)
  const rows = new Float32Array(wide * down * NUMBERS)
  const net = { line: across * NUMBERS, point: NUMBERS }
  const byRow = { line: wide * NUMBERS, point: NUMBERS }
  const byColumn = { line: NUMBERS, point: wide * NUMBERS }

  return (source: Float32Array, target: Float32Array) => {
    smoothLines(down, sideways, source, net, rows, byRow)
    smoothLines(wide, downwards, rows, byColumn, target, byColumn)
  }
}
