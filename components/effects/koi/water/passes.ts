import {
  dropSurface,
  type Mesh,
  makeSurface,
  type Shader,
  type Surface,
  sendCopies,
  type Value,
} from '@/components/effects/koi/drawing/graphics'

type Gl = WebGL2RenderingContext
type Values = Record<string, Value>

export type Size = readonly [width: number, height: number]
/** What is there now, and the picture its next moment is drawn into. */
export type SurfacePair = [now: Surface, next: Surface]
/** Eight numbers for one copy of a strip. */
export type CopyRow = readonly number[]

/** From here on everything lands in `target`, or on the page without one. */
export function openPicture(gl: Gl, target: Surface | null) {
  const { width, height } = target ?? gl.canvas
  gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null)
  gl.viewport(0, 0, width, height)
  gl.disable(gl.BLEND)
  gl.disable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.bindVertexArray(null)
}

export function startBlending(gl: Gl, how: 'over' | 'added' | 'strongest') {
  gl.enable(gl.BLEND)
  gl.blendEquation(how === 'strongest' ? gl.MAX : gl.FUNC_ADD)
  gl.blendFunc(gl.ONE, how === 'over' ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE)
}

export function stopBlending(gl: Gl) {
  gl.blendEquation(gl.FUNC_ADD)
  gl.disable(gl.BLEND)
}

export function drawScreen(gl: Gl, shader: Shader, values: Values) {
  shader.use(values)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

export function drawBox(gl: Gl, shader: Shader, values: Values) {
  shader.use(values)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}

export function drawCopies(
  gl: Gl,
  { array, corners }: Mesh,
  count: number,
  shader: Shader,
  values: Values
) {
  shader.use(values)
  gl.bindVertexArray(array)
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, corners, Math.floor(count))
  gl.bindVertexArray(null)
}

/** Fills `target` with nothing but these spots, laid over one another. */
export function drawSpots(
  gl: Gl,
  target: Surface,
  how: 'added' | 'strongest',
  { mesh, shader, size }: { mesh: Mesh; shader: Shader; size: Size },
  rows: readonly CopyRow[]
) {
  openPicture(gl, target)
  if (rows.length === 0) return
  sendCopies(gl, mesh, rows.flat())
  startBlending(gl, how)
  drawCopies(gl, mesh, rows.length, shader, { size })
  stopBlending(gl)
}

/** One moment of a picture that is worked out from the moment before. */
export function advance(
  gl: Gl,
  pair: SurfacePair,
  shader: Shader,
  values: Values
) {
  const [before, after] = pair
  openPicture(gl, after)
  const texel = [1 / before.width, 1 / before.height]
  drawScreen(gl, shader, { ...values, before, texel })
  pair.reverse()
}

export const makePair = (
  gl: Gl,
  size: Size,
  numbers: 'halves' | 'pair'
): SurfacePair => [
  makeSurface(gl, ...size, numbers),
  makeSurface(gl, ...size, numbers),
]

export function dropSurfaces(gl: Gl, surfaces: readonly Surface[]) {
  for (const surface of surfaces) dropSurface(gl, surface)
}

/** How many cells of so many page pixels cover a page of this size. */
export const cellsOf = ([width, height]: Size, cellPx: number): Size => [
  Math.ceil(width / cellPx),
  Math.ceil(height / cellPx),
]
