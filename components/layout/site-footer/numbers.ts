export const clamp = (value: number) => Math.min(1, Math.max(0, value))

export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share

export function smoothstep(from: number, to: number, value: number): number {
  const share = clamp((value - from) / (to - from))
  return share * share * (3 - 2 * share)
}

/** An even number from 0 to 1: the same for the same angle, without a pattern. */
export function scatter(angle: number): number {
  const wave = Math.sin(angle) * 43758.5453
  return wave - Math.floor(wave)
}

/** Smooth from corner to corner of a grid, where every corner has its number. */
export function noiseBetween(
  cornerAt: (column: number, row: number) => number,
  x: number,
  y: number
): number {
  const column = Math.floor(x)
  const row = Math.floor(y)
  const across = smoothstep(0, 1, x - column)
  const edge = (at: number) =>
    mix(cornerAt(column, at), cornerAt(column + 1, at), across)
  return mix(edge(row), edge(row + 1), smoothstep(0, 1, y - row))
}
