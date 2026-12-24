const SHARPEST = 2

/** Pixels of a picture for one of the page: those of the screen, up to two. */
export const sharpnessOf = (pixelRatio: number) =>
  Math.min(pixelRatio, SHARPEST)

/** Lands on whole pixels, as the browser does with letters and borders. */
export const snapTo = (value: number, ratio: number) =>
  Math.round(value * ratio) / ratio
