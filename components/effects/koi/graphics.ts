/** Small helpers over WebGL2. No library. */

export interface Texture {
  texture: WebGLTexture
  width: number
  height: number
}

export interface Surface extends Texture {
  frame: WebGLFramebuffer
}

export type Value = number | readonly number[] | Float32Array | Texture

interface Slot {
  place: WebGLUniformLocation | null
  type: number
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('no shader')
  gl.shaderSource(
    shader,
    `#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n${source}`
  )
  gl.compileShader(shader)
  return shader
}

/** Shaders that were started on a context and not looked at yet. */
const started = new WeakMap<WebGL2RenderingContext, Set<Shader>>()

interface Parallel {
  readonly COMPLETION_STATUS_KHR: number
}

const parallelOf = (gl: WebGL2RenderingContext): Parallel | null =>
  gl.getExtension('KHR_parallel_shader_compile')

/**
 * A program on the graphics card. Making one only starts the work: asking how
 * it went makes the page wait for the card, so that comes later, from
 * `shadersReady`, or at the first use.
 */
export class Shader {
  readonly gl: WebGL2RenderingContext
  readonly program: WebGLProgram
  private slots: Map<string, Slot> | null = null
  parts: WebGLShader[]

  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.gl = gl
    const program = gl.createProgram()
    this.parts = [
      compile(gl, gl.VERTEX_SHADER, vertex),
      compile(gl, gl.FRAGMENT_SHADER, fragment),
    ]
    for (const part of this.parts) gl.attachShader(program, part)
    gl.linkProgram(program)
    this.program = program
    const waiting = started.get(gl) ?? new Set()
    waiting.add(this)
    started.set(gl, waiting)
  }

  /** True once the card is done. Never waits, where the browser can tell. */
  isDone(parallel: Parallel | null): boolean {
    if (this.slots || !parallel) return true
    const { gl, program } = this
    return gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
  }

  /** Reads the names of its values. Waits if the card is not done. */
  open(): Map<string, Slot> {
    if (this.slots) return this.slots
    const { gl, program, parts } = this
    started.get(gl)?.delete(this)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const reasons = parts.map((part) => gl.getShaderInfoLog(part) ?? '')
      throw new Error(
        `shader did not link: ${gl.getProgramInfoLog(program)} ${reasons.join(' ')}`
      )
    }
    for (const part of parts) gl.deleteShader(part)
    const slots = new Map<string, Slot>()
    const count: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i)
      if (!info) continue
      slots.set(info.name.replace('[0]', ''), {
        place: gl.getUniformLocation(program, info.name),
        type: info.type,
      })
    }
    this.slots = slots
    return slots
  }

  use(values: Record<string, Value>) {
    const { gl } = this
    const slots = this.open()
    gl.useProgram(this.program)
    let unit = 0
    for (const [name, value] of Object.entries(values)) {
      const slot = slots.get(name)
      if (!slot) continue
      const { place, type } = slot
      if (typeof value === 'number') {
        if (type === gl.INT) gl.uniform1i(place, value)
        else gl.uniform1f(place, value)
      } else if ('texture' in value) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, value.texture)
        gl.uniform1i(place, unit)
        unit += 1
      } else if (type === gl.FLOAT) gl.uniform1fv(place, value as number[])
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(place, value as number[])
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(place, value as number[])
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(place, value as number[])
      else if (type === gl.FLOAT_MAT3)
        gl.uniformMatrix3fv(place, false, value as number[])
    }
  }
}

/** Gives the page back to the browser for a moment. */
export const breathe = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      done()
    }
    requestAnimationFrame(() => port2.postMessage(null))
  })

/**
 * Waits for all shaders that were started, without holding up the page, and
 * opens them one by one. `tell` hears how many are done, 0 to 1.
 */
export async function shadersReady(
  gl: WebGL2RenderingContext,
  tell: (share: number) => void = () => undefined
) {
  const parallel = parallelOf(gl)
  const waiting = started.get(gl) ?? new Set<Shader>()
  const total = Math.max(1, waiting.size)
  while (waiting.size > 0) {
    if (gl.isContextLost()) throw new Error('the graphics card let go')
    for (const shader of [...waiting]) {
      if (!shader.isDone(parallel)) continue
      shader.open()
      if (!parallel) break
    }
    tell(1 - waiting.size / total)
    await breathe()
  }
}

/** Waits until the card has done what it was asked so far. */
export async function cardIsIdle(gl: WebGL2RenderingContext) {
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!mark) return
  gl.flush()
  for (let i = 0; i < 600; i++) {
    await breathe()
    const state = gl.getSyncParameter(mark, gl.SYNC_STATUS)
    if (state === gl.SIGNALED || gl.isContextLost()) break
  }
  gl.deleteSync(mark)
}

type Kind = 'bytes' | 'halves' | 'pair'

function setWrap(gl: WebGL2RenderingContext, edge: number) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge)
}

/** A picture the graphics card can draw into. */
export function makeSurface(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  kind: Kind,
  { levels = 1, repeat = false } = {}
): Surface {
  const inside = { bytes: gl.RGBA8, halves: gl.RGBA16F, pair: gl.RG16F }[kind]
  const texture = gl.createTexture()
  const frame = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, levels, inside, width, height)
  setWrap(gl, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR
  )
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0
  )
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  return { texture, frame, width, height }
}

export function dropSurface(gl: WebGL2RenderingContext, surface: Surface) {
  gl.deleteTexture(surface.texture)
  gl.deleteFramebuffer(surface.frame)
}

/** A sheet of numbers the shaders can read, four to a cell. */
export class Sheet implements Texture {
  readonly texture: WebGLTexture
  readonly width: number
  readonly height: number
  /** The numbers of this tick. */
  data: Float32Array
  private before: Float32Array
  mixed: Float32Array
  private gl: WebGL2RenderingContext

  constructor(gl: WebGL2RenderingContext, width: number, height: number) {
    this.gl = gl
    this.width = width
    this.height = height
    this.data = new Float32Array(width * height * 4)
    this.before = new Float32Array(this.data.length)
    this.mixed = new Float32Array(this.data.length)
    this.texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height)
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const) {
      gl.texParameteri(gl.TEXTURE_2D, name, value)
    }
  }

  /** A new tick begins: this tick becomes the last one. */
  turn() {
    const { data, before } = this
    this.data = before
    this.before = data
  }

  /** Something was put down elsewhere, so there is no way in between. */
  hold() {
    this.before.set(this.data)
  }

  /** Sends the numbers of the moment between the last two ticks. */
  send(rows: number, share: number) {
    const { gl, width, data, before, mixed } = this
    if (rows === 0) return
    const count = rows * width * 4
    for (let i = 0; i < count; i++) {
      const from = before[i] ?? 0
      mixed[i] = from + ((data[i] ?? 0) - from) * share
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      width,
      rows,
      gl.RGBA,
      gl.FLOAT,
      mixed,
      0
    )
  }

  drop() {
    this.gl.deleteTexture(this.texture)
  }
}

/** A flat strip, drawn many times with eight numbers for each copy. */
export interface Mesh {
  array: WebGLVertexArrayObject
  copies: WebGLBuffer
  corners: number
}

export function makeStrip(gl: WebGL2RenderingContext, steps: number): Mesh {
  const spots: number[] = []
  for (let i = 0; i <= steps; i++) spots.push(i / steps, -1, i / steps, 1)
  const array = gl.createVertexArray()
  gl.bindVertexArray(array)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const copies = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, copies)
  for (const place of [1, 2]) {
    gl.enableVertexAttribArray(place)
    gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 32, (place - 1) * 16)
    gl.vertexAttribDivisor(place, 1)
  }
  gl.bindVertexArray(null)
  return { array, copies, corners: spots.length / 2 }
}

export function sendCopies(
  gl: WebGL2RenderingContext,
  { copies }: Mesh,
  list: readonly number[]
) {
  gl.bindBuffer(gl.ARRAY_BUFFER, copies)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW)
}

/** Like a strip, but also cut across, so it can bend round things. */
export function makeSheet(
  gl: WebGL2RenderingContext,
  steps: number,
  across: number
): Mesh {
  const spots: number[] = []
  const at = (step: number, i: number) => [step / steps, (i / across) * 2 - 1]
  for (let i = 0; i < across; i++) {
    const isFirst = i === 0
    for (let step = 0; step <= steps; step++) {
      if (step === 0 && !isFirst) spots.push(...at(0, i))
      spots.push(...at(step, i), ...at(step, i + 1))
      if (step === steps && i < across - 1) spots.push(...at(steps, i + 1))
    }
  }
  const mesh = makeStrip(gl, 1)
  gl.bindVertexArray(mesh.array)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)
  return { ...mesh, corners: spots.length / 2 }
}

/** A smooth-edged picture with depth, copied into a plain one when done. */
export class Studio {
  readonly picture: Surface
  gl: WebGL2RenderingContext
  private frame: WebGLFramebuffer
  private color: WebGLRenderbuffer
  private depth: WebGLRenderbuffer

  constructor(
    gl: WebGL2RenderingContext,
    width: number,
    height: number,
    samples: number
  ) {
    this.gl = gl
    const levels = Math.min(
      6,
      Math.floor(Math.log2(Math.max(width, height))) + 1
    )
    this.picture = makeSurface(gl, width, height, 'bytes', { levels })
    this.frame = gl.createFramebuffer()
    this.color = gl.createRenderbuffer()
    this.depth = gl.createRenderbuffer()
    const most = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES) as number)
    for (const [buffer, format] of [
      [this.color, gl.RGBA8],
      [this.depth, gl.DEPTH_COMPONENT24],
    ] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(
        gl.RENDERBUFFER,
        most,
        format,
        width,
        height
      )
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      this.color
    )
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      this.depth
    )
  }

  open() {
    const { gl, picture } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    gl.viewport(0, 0, picture.width, picture.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clearDepth(1)
    gl.depthMask(true)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }

  close() {
    const { gl, picture } = this
    const { width, height } = picture
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.frame)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, picture.frame)
    gl.blitFramebuffer(
      0,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST
    )
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, picture.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  drop() {
    const { gl } = this
    dropSurface(gl, this.picture)
    gl.deleteFramebuffer(this.frame)
    gl.deleteRenderbuffer(this.color)
    gl.deleteRenderbuffer(this.depth)
  }
}
