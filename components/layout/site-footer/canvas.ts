const LONGEST_TICK_SECONDS = 0.05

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

/** A canvas that changes its size is empty: true when that has happened. */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  { clientWidth, clientHeight }: Element,
  sharpest: number,
  widest = Number.POSITIVE_INFINITY
): boolean {
  const most = Math.min(sharpest, widest / clientWidth)
  const sharp = Math.min(window.devicePixelRatio, most)
  const width = Math.max(1, Math.round(clientWidth * sharp))
  const height = Math.max(1, Math.round(clientHeight * sharp))
  if (canvas.width === width && canvas.height === height) return false
  canvas.width = width
  canvas.height = height
  return true
}

export function onResize(box: Element, fit: () => void): () => void {
  const resizer = new ResizeObserver(fit)
  resizer.observe(box)
  fit()
  return () => resizer.disconnect()
}
