export function clamp(min: number, input: number, max: number): number {
  return Math.max(min, Math.min(input, max))
}

export function lerp(start: number, end: number, amount: number): number {
  return (1 - amount) * start + amount * end
}

export function mapRange(
  inMin: number,
  inMax: number,
  input: number,
  outMin: number,
  outMax: number,
  shouldClamp = false
): number {
  const result =
    ((input - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin

  if (!shouldClamp) return result

  const isInverted = outMin > outMax
  return isInverted
    ? clamp(outMax, result, outMin)
    : clamp(outMin, result, outMax)
}

export function truncate(value: number, decimals: number): number {
  return Number.parseFloat(value.toFixed(decimals))
}

export function modulo(n: number, d: number): number {
  if (d === 0) return n
  if (d < 0) return Number.NaN
  return ((n % d) + d) % d
}

export function roundTo(value: number, multiple: number): number {
  return Math.round(value / multiple) * multiple
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function radToDeg(radians: number): number {
  return (radians * 180) / Math.PI
}

export function distance(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)
}

export function normalize(min: number, max: number, value: number): number {
  return (value - min) / (max - min)
}
