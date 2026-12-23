import { PondLife } from './life'
import { type HeadFile, unpackHead } from './sculpt/file'
import { STYLE_EVENT } from './switcher'

const HEAD_FILE = '/pond/head.bin'
const STYLES = ['a', 'b', 'c'] as const
const NO_FOOD =
  'a, button, input, textarea, select, summary, video, label, footer, [role="dialog"], [role="button"], [data-no-food]'
const STILL_TAP = 8
const LONG_TAP_MS = 450

async function loadHead(): Promise<HeadFile> {
  const answer = await fetch(HEAD_FILE)
  if (!(answer.ok && answer.body)) {
    throw new Error(`the head file answered ${answer.status}`)
  }
  const open = answer.body.pipeThrough(new DecompressionStream('gzip'))
  return unpackHead(await new Response(open).arrayBuffer())
}

function styleAsked(): number {
  const asked = new URLSearchParams(window.location.search).get('pond')
  return Math.max(0, STYLES.indexOf(asked as (typeof STYLES)[number]))
}

/** Opens the pond on `canvas`. Resolves to a function that closes it. */
export async function openPond(canvas: HTMLCanvasElement): Promise<() => void> {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  const canDraw = gl?.getExtension('EXT_color_buffer_float')
  if (!(gl && canDraw) || typeof DecompressionStream === 'undefined') {
    console.warn('[koi] this browser cannot draw the water')
    return () => undefined
  }
  const head = await loadHead()

  let isOpen = true
  const close = () => {
    if (!isOpen) return
    isOpen = false
    life.drop()
    observer.disconnect()
    closing.abort()
    canvas.hidden = true
  }
  const life = new PondLife(canvas, gl, head, {
    onGiveUp: close,
    style: styleAsked(),
  })
  if (process.env.NODE_ENV === 'development')
    Object.assign(window, { __pond: life })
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
    ({ clientX, clientY, pointerType }) => {
      if (pointerType === 'mouse') life.point(clientX, clientY)
    },
    passive
  )
  listenForFood(life, passive)
  document.documentElement.addEventListener(
    'pointerleave',
    () => life.leave(),
    passive
  )
  document.addEventListener('visibilitychange', play, passive)
  window.addEventListener(
    STYLE_EVENT,
    () => life.setStyle(styleAsked()),
    passive
  )
  canvas.addEventListener('webglcontextlost', close, { signal: closing.signal })
  observer.observe(document.documentElement)
  play()
  console.info('[koi] the pond is open')
  return close
}

/** A click or tap feeds, unless it was a drag, a long press or on a control. */
function listenForFood(
  life: PondLife,
  options: { passive: true; signal: AbortSignal }
) {
  let down: { x: number; y: number; at: number } | null = null
  window.addEventListener(
    'pointerdown',
    ({ clientX, clientY, isPrimary, button, target }) => {
      const isControl =
        target instanceof Element && target.closest(NO_FOOD) !== null
      down =
        isPrimary && button === 0 && !isControl
          ? { x: clientX, y: clientY, at: performance.now() }
          : null
    },
    options
  )
  window.addEventListener(
    'pointerup',
    ({ clientX, clientY }) => {
      if (!down) return
      const { x, y, at } = down
      down = null
      const moved = Math.hypot(clientX - x, clientY - y)
      const isSelecting = window.getSelection()?.isCollapsed === false
      if (moved > STILL_TAP || performance.now() - at > LONG_TAP_MS) return
      if (isSelecting) return
      life.feed(clientX, clientY)
    },
    options
  )
  window.addEventListener(
    'pointercancel',
    () => {
      down = null
    },
    options
  )
}
