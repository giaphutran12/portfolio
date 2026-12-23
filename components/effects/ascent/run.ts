import { clamp, heldPose } from './spine'
import type { Frame, WorkerMessage } from './worker'

// Only layout, input and the clock stay on the page. In particular, building
// the ink sheet must not hold up scrolling through the preceding X feed.
export function play(track: HTMLElement, canvas: HTMLCanvasElement) {
  if (!canvas.transferControlToOffscreen || typeof Worker === 'undefined') {
    track.hidden = true
    return
  }
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
    name: 'ascent',
  })
  const small = matchMedia('(width < 750px)').matches
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController()
  const options = { signal: events.signal, passive: true }
  const surface = canvas.transferControlToOffscreen()
  const init: WorkerMessage = { type: 'init', surface, small }
  worker.postMessage(init, [surface])
  let visible = false
  let busy = true
  let dirty = true
  let request = 0
  let top = 0
  let range = 1
  let ratio = Math.min(window.devicePixelRatio, small ? 1.35 : 1.75)
  let count = 0
  let duration = 0
  const frame: Frame = {
    type: 'frame',
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    p: 0,
    now: 0,
    still: false,
  }
  function measure() {
    const rect = track.getBoundingClientRect()
    top =
      rect.top +
      window.scrollY -
      Number.parseFloat(getComputedStyle(canvas).top)
    range = Math.max(1, rect.height - canvas.clientHeight)
    const scale = Math.min(
      ratio,
      2200 / canvas.clientWidth,
      1800 / canvas.clientHeight
    )
    frame.w = Math.max(1, Math.round(canvas.clientWidth * scale))
    frame.h = Math.max(1, Math.round(canvas.clientHeight * scale))
    frame.still = still.matches
    dirty = true
  }
  function tick(now: number) {
    request = 0
    if (!visible || document.hidden) return
    // Drop obsolete requests rather than let a slow renderer build a queue.
    if (!busy && (dirty || !frame.still)) {
      const dt = now - frame.now
      if (!frame.still && frame.now && dt < 500) {
        duration += dt
        // Give fast GPUs the full sheet. On a fill-limited device,
        // respond before the first stroke, not after 45 slow paints.
        if (++count === 12) {
          const floor = Math.min(0.88, Math.max(0.55, 864 / canvas.clientWidth))
          if (duration > 254 && ratio > floor) {
            ratio = Math.max(floor, ratio * (duration > 480 ? 0.66 : 0.85))
            measure()
          }
          count = 0
          duration = 0
        }
      }
      frame.p = frame.still ? heldPose : clamp((window.scrollY - top) / range)
      frame.now = now
      dirty = false
      busy = true
      worker.postMessage(frame)
    }
    if (!frame.still) request = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(request)
    frame.now = 0
    if (!visible || document.hidden) return
    measure()
    request = requestAnimationFrame(tick)
  }
  function dispose() {
    cancelAnimationFrame(request)
    observer.disconnect()
    resize.disconnect()
    events.abort()
    worker.terminate()
  }
  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting)
    sync()
  })
  observer.observe(track)
  const resize = new ResizeObserver(sync)
  resize.observe(canvas)
  resize.observe(document.documentElement)
  worker.addEventListener(
    'message',
    ({ data }) => {
      busy = false
      if (data === 'restore') sync()
      else if (dirty && visible && !request)
        request = requestAnimationFrame(tick)
    },
    options
  )
  worker.addEventListener(
    'error',
    () => {
      track.hidden = true
      dispose()
    },
    options
  )
  still.addEventListener('change', sync, options)
  document.addEventListener('visibilitychange', sync, options)
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!visible || e.pointerType === 'touch') return
      frame.x = (e.clientX / window.innerWidth) * 2 - 1
      frame.y = (e.clientY / window.innerHeight) * 2 - 1
    },
    options
  )
  document.documentElement.addEventListener(
    'pointerleave',
    () => {
      frame.x = 0
      frame.y = 0
    },
    options
  )
  return dispose
}
