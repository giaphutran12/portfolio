export type Vector = readonly [number, number, number]

/** Points lie in one long row of numbers, three for each. */
export const NUMBERS = 3

export const pointAt = (points: Float32Array, start: number): Vector => [
  points[start] as number,
  points[start + 1] as number,
  points[start + 2] as number,
]

export function placeAt(points: Float32Array, start: number, at: Vector) {
  points[start] = at[0]
  points[start + 1] = at[1]
  points[start + 2] = at[2]
}

/** From one spot so many times a way further. */
export const along = (from: Vector, way: Vector, times: number): Vector => [
  from[0] + way[0] * times,
  from[1] + way[1] * times,
  from[2] + way[2] * times,
]

export const between = (from: Vector, to: Vector): Vector => [
  to[0] - from[0],
  to[1] - from[1],
  to[2] - from[2],
]

export const dot = (a: Vector, b: Vector) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const lengthOf = (a: Vector) => Math.sqrt(dot(a, a))

/** The direction that stands on both, one long. */
export function normalTo(a: Vector, b: Vector): Vector {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  const long = lengthOf([x, y, z]) || 1
  return [x / long, y / long, z / long]
}
