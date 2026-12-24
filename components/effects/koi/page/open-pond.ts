import type { Painter } from '@/components/effects/koi/drawing/animal-painter'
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
import { listenForFood } from './feeding-taps'
import { noteProgress } from './loading-progress'
import { PondLife, sizeCanvas } from './pond-life'

const RESIZE_SETTLES_MS = 180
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

interface Drawings {
  PainterOfAnimals: typeof Painter
  head: Shape
  leg: Shape
}

const nothingToClose = () => undefined

async function loadShape(path: string, share: number): Promise<Shape> {
  const answer = await fetch(path)
  if (!(answer.ok && answer.body)) {
    throw new Error(`${path} answered ${answer.status}`)
  }
  const open = answer.body.pipeThrough(new DecompressionStream('gzip'))
  const shape = unpackShape(await new Response(open).arrayBuffer())
  noteProgress('shapes', share)
  return shape
}

async function loadDrawings(): Promise<Drawings> {
  const shapes = Promise.all([
    loadShape('/pond/dragon-head.bin', 0.7),
    loadShape('/pond/dragon-leg.bin', 0.3),
  ])
  const { Painter: PainterOfAnimals } = await import(
    '@/components/effects/koi/drawing/animal-painter'
  )
  noteProgress('code')
  const [head, leg] = await shapes
  noteProgress('shapes')
  return { PainterOfAnimals, head, leg }
}

/** Null where the card cannot draw into pictures of real numbers. */
function openCard(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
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
  return canDraw ? gl : null
}

/** Paints the brush, then has everything ready that draws the animals. */
async function preparePainter(
  { pond, world }: PondLife,
  { PainterOfAnimals, head, leg }: Drawings
): Promise<Painter> {
  const { gl, brush } = pond
  const shader = brushShader(gl)
  await shadersReady(gl, (share) => noteProgress('shaders', share * 0.6))
  paintBrush(gl, brush, shader)
  await cardIsIdle(gl)
  const painter = new PainterOfAnimals(gl, brush.texture, { head, leg })
  painter.add(world.mainAnimal.animalBody)
  await breathe()
  await painter.ready((share) => noteProgress('shaders', 0.6 + share * 0.4))
  return painter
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
    return nothingToClose
  }
  const drawings = await loadDrawings()
  await cardAnswers()
  await breathe()
  const gl = openCard(canvas)
  if (!gl) {
    console.warn('[koi] this browser cannot draw the water')
    return nothingToClose
  }
  await breathe()

  const closing = new AbortController()
  const { signal } = closing
  const close = () => closing.abort()
  canvas.addEventListener('webglcontextlost', close, { signal })
  canvas.style.visibility = 'hidden'
  const beast = await openDragonRig(breathe)
  if (signal.aborted) return close
  const life = new PondLife(canvas, gl, { beast, onGiveUp: close })
  signal.addEventListener('abort', () => {
    life.drop()
    canvas.hidden = true
  })
  life.world.arrival.guide = awaitLoaderKoi
  await breathe()

  const painter = await preparePainter(life, drawings)
  if (signal.aborted) return close
  life.pond.painter = painter
  await life.open(breathe)
  await cardIsIdle(gl)
  if (signal.aborted) return close
  life.rehearse()
  await cardIsIdle(gl)
  noteProgress('picture')
  if (signal.aborted) return close
  canvas.style.visibility = ''
  if (process.env.NODE_ENV === 'development')
    Object.assign(window, { __pond: life })
  bringToLife(life, signal)
  console.info('[koi] the pond is open')
  return close
}

/** From here on it moves, and hears the reader and the window. */
function bringToLife(life: PondLife, signal: AbortSignal) {
  const how = { passive: true, signal } as const
  const root = document.documentElement
  const play = () => {
    if (document.hidden) life.stop()
    else life.start()
  }
  const point = ({ clientX, clientY, pointerType }: PointerEvent) => {
    if (pointerType !== 'mouse') return
    life.point(clientX, clientY, performance.now())
  }
  window.addEventListener('pointermove', point, how)
  listenForFood((x, y) => life.feed(x, y), how)
  root.addEventListener('pointerleave', () => life.leave(), how)
  document.addEventListener('visibilitychange', play, how)
  refitWithWindow(life, signal)
  play()
}

function refitWithWindow(life: PondLife, signal: AbortSignal) {
  let settling = 0
  const observer = new ResizeObserver(() => {
    window.clearTimeout(settling)
    settling = window.setTimeout(() => life.refit(), RESIZE_SETTLES_MS)
  })
  observer.observe(document.documentElement)
  signal.addEventListener('abort', () => {
    window.clearTimeout(settling)
    observer.disconnect()
  })
}
