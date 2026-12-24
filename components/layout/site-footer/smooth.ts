/** So many times finer than the net itself is what one sees of it. */
export const FINER = 3

export const finely = (count: number) => (count - 1) * FINER + 1

interface Blend {
  /** Four neighbours on the line, and how much of each. */
  from: Uint16Array
  much: Float32Array
}

/** A round curve through every point of a line, also at its two ends. */
function blendOf(count: number): Blend {
  const fine = finely(count)
  const from = new Uint16Array(fine * 4)
  const much = new Float32Array(fine * 4)
  for (let i = 0; i < fine; i++) {
    const start = Math.min(Math.floor(i / FINER), count - 2)
    const t = i / FINER - start
    const shares = [
      ((2 - t) * t - 1) * t * 0.5,
      ((3 * t - 5) * t * t + 2) * 0.5,
      ((4 - 3 * t) * t + 1) * t * 0.5,
      (t - 1) * t * t * 0.5,
    ] as [number, number, number, number]
    if (start === 0) {
      shares[1] += shares[0] * 2
      shares[2] -= shares[0]
      shares[0] = 0
    }
    if (start === count - 2) {
      shares[2] += shares[3] * 2
      shares[1] -= shares[3]
      shares[3] = 0
    }
    for (let k = 0; k < 4; k++) {
      from[i * 4 + k] = Math.min(Math.max(start - 1 + k, 0), count - 1)
      much[i * 4 + k] = shares[k] as number
    }
  }
  return { from, much }
}

/** Makes a net of points, three numbers each, finer without a corner in it. */
export function smoother(across: number, down: number) {
  const wide = finely(across)
  const sideways = blendOf(across)
  const downwards = blendOf(down)
  const rows = new Float32Array(wide * down * 3)

  const blend = (
    source: Float32Array,
    target: Float32Array,
    to: number,
    [a, b, c, d]: readonly [number, number, number, number],
    much: Float32Array,
    first: number
  ) => {
    const p = much[first] as number
    const q = much[first + 1] as number
    const r = much[first + 2] as number
    const s = much[first + 3] as number
    for (let axis = 0; axis < 3; axis++) {
      target[to + axis] =
        (source[a + axis] as number) * p +
        (source[b + axis] as number) * q +
        (source[c + axis] as number) * r +
        (source[d + axis] as number) * s
    }
  }

  return (net: Float32Array, target: Float32Array) => {
    for (let row = 0; row < down; row++) {
      for (let i = 0; i < wide; i++) {
        const spot = (k: number) =>
          (row * across + (sideways.from[i * 4 + k] as number)) * 3
        const four = [spot(0), spot(1), spot(2), spot(3)] as const
        blend(net, rows, (row * wide + i) * 3, four, sideways.much, i * 4)
      }
    }
    for (let row = 0; row < finely(down); row++) {
      const start = (k: number) =>
        (downwards.from[row * 4 + k] as number) * wide * 3
      const [a, b, c, d] = [start(0), start(1), start(2), start(3)]
      for (let i = 0; i < wide * 3; i += 3) {
        const four = [a + i, b + i, c + i, d + i] as const
        blend(rows, target, row * wide * 3 + i, four, downwards.much, row * 4)
      }
    }
  }
}
