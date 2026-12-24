import { Cloth, SOFTWARE_DRAWING } from './cloth'
import type { Field } from './field'
import { Pond } from './pond'
import { bestOf, isFastEnough, timeGraphics, whenReady } from './speed-test'

const GRAPHICS: WebGLContextAttributes = {
  alpha: true,
  premultipliedAlpha: true,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: 'high-performance',
}

interface FieldOptions {
  /** Uses the graphics even where they are slow or only pretended. */
  canForce: boolean
  small: boolean
  seed: number
}

function getGl(canvas: OffscreenCanvas, isPicky: boolean) {
  const gl = canvas.getContext('webgl2', {
    ...GRAPHICS,
    failIfMajorPerformanceCaveat: isPicky,
  })
  return gl?.getExtension('EXT_color_buffer_float') ? gl : null
}

async function hasFastGraphics() {
  const probe = getGl(new OffscreenCanvas(1, 1), true)
  if (!probe) return false
  const milliseconds = await bestOf(() => timeGraphics(probe))
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  console.info(`[field] graphics test took ${milliseconds.toFixed(1)} ms`)
  return isFastEnough(milliseconds)
}

async function openPond(gl: WebGL2RenderingContext, options: FieldOptions) {
  const began = performance.now()
  const pond = new Pond(gl, {
    seed: options.seed,
    isSmall: options.small,
    isJudged: !options.canForce,
  })
  await whenReady(pond.programs)
  const took = (performance.now() - began).toFixed(0)
  console.info(`[field] the water was ready after ${took} ms`)
  return pond
}

export async function openField(
  canvas: OffscreenCanvas,
  options: FieldOptions
): Promise<Field | null> {
  const { canForce, seed } = options
  const canUseGl = canForce || (await hasFastGraphics())
  const gl = canUseGl ? getGl(canvas, !canForce) : null
  if (gl) return openPond(gl, options)
  const context = canvas.getContext('2d', SOFTWARE_DRAWING)
  return context && new Cloth(context, seed)
}
