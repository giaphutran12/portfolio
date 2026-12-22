import { PondLife } from './life'

/** Opens the pond on `canvas`. Returns a function that closes it. */
export function openPond(canvas: HTMLCanvasElement): () => void {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  if (!gl?.getExtension('EXT_color_buffer_float')) {
    console.warn('[koi] this browser cannot draw the water')
    return () => undefined
  }

  let isOpen = true
  const close = () => {
    if (!isOpen) return
    isOpen = false
    life.drop()
    observer.disconnect()
    closing.abort()
    canvas.hidden = true
  }
  const life = new PondLife(canvas, gl, close)
  const closing = new AbortController()
  const passive = { passive: true, signal: closing.signal } as const

  const play = () => {
    if (document.hidden) life.stop()
    else life.start()
  }
  let resizing = 0
  const observer = new ResizeObserver(() => {
    window.clearTimeout(resizing)
    resizing = window.setTimeout(() => isOpen && life.resize(), 180)
  })

  window.addEventListener(
    'pointermove',
    ({ clientX, clientY, movementX, movementY }) =>
      life.point(clientX, clientY, Math.hypot(movementX, movementY)),
    passive
  )
  window.addEventListener(
    'pointerdown',
    ({ clientX, clientY }) => life.tap(clientX, clientY),
    passive
  )
  document.documentElement.addEventListener(
    'pointerleave',
    () => life.leave(),
    passive
  )
  document.addEventListener('visibilitychange', play, passive)
  canvas.addEventListener('webglcontextlost', close, { signal: closing.signal })
  observer.observe(document.documentElement)
  play()
  console.info('[koi] the pond is open')
  return close
}
