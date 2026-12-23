export const STRAND_COUNT = 46
/** Bends in one strand. */
export const STRAND_POINTS = 64

/** The same numbers every time, so the light looks the same on every visit. */
function numbers(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

/**
 * Two rows of four for every strand: how far out, how long in radians, how wide
 * and how bright; then its tilt, its lean, its speed and where it starts.
 */
export function strandLooks(): Float32Array {
  const next = numbers(17)
  const between = (from: number, to: number) => from + (to - from) * next()
  const looks: number[] = []
  for (let i = 0; i < STRAND_COUNT; i++) {
    const share = i / (STRAND_COUNT - 1)
    const isBold = i % 5 === 0
    looks.push(
      290 + 350 * share + between(-10, 10),
      between(0.5, 1.9),
      isBold ? between(3, 4.4) : between(1.2, 2.2),
      (isBold ? 0.95 : between(0.4, 0.75)) * (1 - 0.4 * share),
      between(0.05, 0.36),
      between(-0.5, 0.5),
      between(36, 62),
      (i * 2.39996) % (Math.PI * 2)
    )
  }
  return new Float32Array(looks)
}
