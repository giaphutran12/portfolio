import { NUMBERS } from './vector'

/** So many times finer than the net itself is what one sees of it. */
const FINER = 3

export const finely = (count: number) => (count - 1) * FINER + 1

type Four = [number, number, number, number]

/** Four neighbours on the line, and how much of each. */
interface Blend {
  near: Four
  much: Four
}

/** A round curve through every point of a line, also at its two ends. */
function curveShares(t: number, isFirst: boolean, isLast: boolean): Four {
  const a = ((2 - t) * t - 1) * t * 0.5
  const b = ((3 * t - 5) * t * t + 2) * 0.5
  const c = ((4 - 3 * t) * t + 1) * t * 0.5
  const d = (t - 1) * t * t * 0.5
  if (isFirst) return [0, b + a * 2, c - a, d]
  if (isLast) return [a, b - d, c + d * 2, 0]
  return [a, b, c, d]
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

interface Net {
  points: Float32Array
  /** From one line to the next, and from point to point on it. */
  line: number
  point: number
}

function smoothLines(count: number, blends: Blend[], from: Net, to: Net) {
  for (let line = 0; line < count; line++) {
    const start = line * from.line
    let next = line * to.line
    for (const { near, much } of blends) {
      for (let axis = 0; axis < NUMBERS; axis++) {
        const first = start + axis
        to.points[next + axis] =
          (from.points[first + near[0] * from.point] as number) * much[0] +
          (from.points[first + near[1] * from.point] as number) * much[1] +
          (from.points[first + near[2] * from.point] as number) * much[2] +
          (from.points[first + near[3] * from.point] as number) * much[3]
      }
      next += to.point
    }
  }
}

/** Makes a net of points, three numbers each, finer without a corner in it. */
export function smoother(across: number, down: number) {
  const row = finely(across) * NUMBERS
  const sideways = blendsOf(across)
  const downwards = blendsOf(down)
  const rows = new Float32Array(row * down)

  return (points: Float32Array, target: Float32Array) => {
    const net = { points, line: across * NUMBERS, point: NUMBERS }
    const wide = { points: rows, line: row, point: NUMBERS }
    const columns = { points: rows, line: NUMBERS, point: row }
    smoothLines(down, sideways, net, wide)
    smoothLines(finely(across), downwards, columns, {
      ...columns,
      points: target,
    })
  }
}
