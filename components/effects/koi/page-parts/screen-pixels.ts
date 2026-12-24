const SHARPEST = 2

export const sharpnessOf = (pixelRatio: number) =>
  Math.min(pixelRatio, SHARPEST)

export const snapTo = (value: number, ratio: number) =>
  Math.round(value * ratio) / ratio
