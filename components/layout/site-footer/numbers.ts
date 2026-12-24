export const clamp = (value: number) => Math.min(1, Math.max(0, value))

export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share

/** Starts and ends softly. */
export const ease = (share: number) => share * share * (3 - 2 * share)

export const smoothstep = (from: number, to: number, value: number) =>
  ease(clamp((value - from) / (to - from)))

/** An even number from 0 to 1: the same for the same angle, without a pattern. */
export function scatter(angle: number): number {
  const wave = Math.sin(angle) * 43758.5453
  return wave - Math.floor(wave)
}

/** Between the four corners of a square, row by row from the top left. */
export const mixSquare = (
  topLeft: number,
  topRight: number,
  bottomLeft: number,
  bottomRight: number,
  across: number,
  down: number
) =>
  mix(
    mix(topLeft, topRight, across),
    mix(bottomLeft, bottomRight, across),
    down
  )
