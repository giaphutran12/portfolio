export const clamp = (value: number) => Math.min(1, Math.max(0, value))

export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share

export const ease = (share: number) => share * share * (3 - 2 * share)

export const smoothstep = (from: number, to: number, value: number) =>
  ease(clamp((value - from) / (to - from)))

export function scatter(angle: number): number {
  const wave = Math.sin(angle) * 43758.5453
  return wave - Math.floor(wave)
}

export function noiseBetween(
  cornerAt: (column: number, row: number, layer: number) => number,
  x: number,
  y: number,
  layer = 0
): number {
  const column = Math.floor(x)
  const row = Math.floor(y)
  const across = ease(x - column)
  const right = column + 1
  const above = mix(
    cornerAt(column, row, layer),
    cornerAt(right, row, layer),
    across
  )
  const below = mix(
    cornerAt(column, row + 1, layer),
    cornerAt(right, row + 1, layer),
    across
  )
  return mix(above, below, ease(y - row))
}
