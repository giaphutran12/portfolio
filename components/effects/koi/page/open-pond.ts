import { brushShader, paintBrush } from '@/components/effects/koi/drawing/brush'
import {
  breathe,
  cardAnswers,
  cardIsIdle,
  shadersReady,
} from '@/components/effects/koi/drawing/graphics'
import {
  type Shape,
  unpackShape,
} from '@/components/effects/koi/drawing/packed-shapes'
import { openDragonRig } from '@/components/effects/koi/falling/fall-scene'
import { awaitLoaderKoi } from '@/components/effects/koi/page-parts/loader-koi'
import { noteProgress } from './loading-progress'
import { PondLife, sizeCanvas } from './pond-life'

const SHAPES = ['/pond/dragon-head.bin', '/pond/dragon-leg.bin'] as const
const NO_FOOD =
  'a, button, input, textarea, select, summary, video, label, footer, [role="dialog"], [role="button"], [data-no-food]'
const STILL_TAP = 8
const LATER_ASKED = [
  'KHR_parallel_shader_compile',
  'OES_texture_float_linear',
  'OES_texture_half_float_linear',
  'EXT_color_buffer_half_float',
  'EXT_texture_filter_anisotropic',
  'WEBGL_multisampled_render_to_texture',
  'WEBGL_render_shared_exponent',
  'WEBGL_clip_cull_distance',
  'WEBGL_multi_draw',
  'WEBGL_lose_context',
] as const
const LONG_TAP_MS = 450

async function loadShape(path: string): Promise<Shape> {
  const answer = await fetch(path)
  if (!(answer.ok && answer.body)) {
    throw new Error(`${path} answered ${answer.status}`)
  }
  const open = answer.body.pipeThrough(new DecompressionStream('gzip'))
  const shape = unpackShape(await new Response(open).arrayBuffer())
  noteProgress('shapes', path === SHAPES[0] ? 0.7 : 0.3)
  return shape
}

/**
 * Opens the pond on `canvas`, in small steps. Between two of them the page has
 * its time back, and nothing ever waits for the graphics card. Resolves to a
 * function that closes the pond.
 */
export async function openPond(canvas: HTMLCanvasElement): Promise<() => void> {
  noteProgress('code', 0.5)
  if (typeof DecompressionStream === 'undefined') {
    console.warn('[koi] this browser cannot open the shapes')
    return () => undefined
  }
  const loading = Promise.all(SHAPES.map(loadShape))
  const { Painter } = await import(
    '@/components/effects/koi/drawing/animal-painter'
  )
  noteProgress('code')
  const [head, leg] = await loading
  noteProgress('shapes')
  await cardAnswers()
  await breathe()

  sizeCanvas(canvas)
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  const canDraw = gl?.getExtension('EXT_color_buffer_float')
  /** Asking later would wait for whatever the card is doing then. */
  for (const name of LATER_ASKED) gl?.getExtension(name)
  if (!(gl && canDraw && head && leg)) {
    console.warn('[koi] this browser cannot draw the water')
    return () => undefined
  }
  await breathe()

  let isOpen = true
  const closing = new AbortController()
  const close = () => {
    if (!isOpen) return
    isOpen = false
    life.drop()
    observer.disconnect()
    closing.abort()
    canvas.hidden = true
  }
  canvas.addEventListener('webglcontextlost', close, { signal: closing.signal })
  canvas.style.visibility = 'hidden'
  const observer = new ResizeObserver(() => {
    window.clearTimeout(resizing)
    resizing = window.setTimeout(() => isOpen && life.refit(), 180)
  })
  let resizing = 0
  const beast = await openDragonRig(breathe)
  const life = new PondLife(canvas, gl, { beast, onGiveUp: close })
  const { pond } = life
  life.world.arrival.guide = awaitLoaderKoi
  await breathe()

  const brush = brushShader(gl)
  await shadersReady(gl, (share) => noteProgress('shaders', share * 0.6))
  paintBrush(gl, pond.brush, brush)
  await cardIsIdle(gl)
  const painter = new Painter(gl, pond.brush.texture, { head, leg })
  painter.add(life.world.mainAnimal.animalBody)
  await breathe()
  await painter.ready((share) => noteProgress('shaders', 0.6 + share * 0.4))
  if (!isOpen) return close
  pond.painter = painter
  await life.open(breathe)
  await cardIsIdle(gl)
  if (!isOpen) return close
  life.rehearse()
  await cardIsIdle(gl)
  noteProgress('picture')
  if (!isOpen) return close
  canvas.style.visibility = ''

  if (process.env.NODE_ENV === 'development')
    Object.assign(window, { __pond: life })
  const passive = { passive: true, signal: closing.signal } as const
  const play = () => {
    if (document.hidden) life.stop()
    else life.start()
  }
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
