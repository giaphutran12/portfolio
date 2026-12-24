const LONGEST_TICK_SECONDS = 0.05

/**
 * Calls `draw` for every picture, with the seconds since the last one. A long
 * pause counts as a short one. Returns what stops it.
 */
export function everyFrame(
  draw: (seconds: number) => void,
  longestSeconds = LONGEST_TICK_SECONDS
): () => void {
  let last = performance.now()
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    const seconds = Math.max(0, now - last) / 1000
    last = now
    draw(Math.min(seconds, longestSeconds))
  }
  let frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

/** How sharp a canvas may be: pixels for each CSS pixel, and pixels across. */
export interface Sharpness {
  sharpest: number
  widest?: number
}

/** A canvas that changes its size is empty: true when that has happened. */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  { clientWidth, clientHeight }: Element,
  { sharpest, widest = Number.POSITIVE_INFINITY }: Sharpness
): boolean {
  const sharp = Math.min(
    window.devicePixelRatio,
    sharpest,
    widest / clientWidth
  )
  const width = Math.max(1, Math.round(clientWidth * sharp))
  const height = Math.max(1, Math.round(clientHeight * sharp))
  if (canvas.width === width && canvas.height === height) return false
  canvas.width = width
  canvas.height = height
  return true
}

/** Fits canvases to a box now and whenever it changes. Returns what stops it. */
export function keepFitted(
  canvases: readonly HTMLCanvasElement[],
  box: Element,
  sharpness: Sharpness,
  onEmptied: () => void
): () => void {
  const fit = () => {
    const emptied = canvases.filter((one) => fitCanvas(one, box, sharpness))
    if (emptied.length > 0) onEmptied()
  }
  const resizer = new ResizeObserver(fit)
  resizer.observe(box)
  fit()
  return () => resizer.disconnect()
}
