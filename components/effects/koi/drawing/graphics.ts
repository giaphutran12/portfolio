/** Small helpers over WebGL2. No library. */
import { NumbersBetweenTicks } from './numbers-between-ticks'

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
  private readonly parts: WebGLShader[]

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
    const { gl, parts } = this
    started.get(gl)?.delete(this)
    this.throwIfUnlinked()
    for (const part of parts) gl.deleteShader(part)
    this.slots = this.readSlots()
    return this.slots
  }

  private throwIfUnlinked() {
    const { gl, program, parts } = this
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return
    const reasons = parts.map((part) => gl.getShaderInfoLog(part) ?? '')
    throw new Error(
      `shader did not link: ${gl.getProgramInfoLog(program)} ${reasons.join(' ')}`
    )
  }

  private readSlots() {
    const { gl, program } = this
    const slots = new Map<string, Slot>()
    const count: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i)
      if (!info) continue
      const place = gl.getUniformLocation(program, info.name)
      slots.set(info.name.replace('[0]', ''), { place, type: info.type })
    }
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
      if (typeof value === 'number') gl.uniform1f(slot.place, value)
      else if ('texture' in value) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, value.texture)
        gl.uniform1i(slot.place, unit)
        unit += 1
      } else this.sendList(slot, value as Float32List)
    }
  }

  private sendList({ place, type }: Slot, list: Float32List) {
    const { gl } = this
    if (type === gl.FLOAT) gl.uniform1fv(place, list)
    else if (type === gl.FLOAT_VEC2) gl.uniform2fv(place, list)
    else if (type === gl.FLOAT_VEC3) gl.uniform3fv(place, list)
    else if (type === gl.FLOAT_VEC4) gl.uniform4fv(place, list)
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
  tell: (share: number) => void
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

const CARD_PATIENCE_MS = 2000

/** Waits, off the page, until the graphics card has time for somebody new. */
export const cardAnswers = () =>
  new Promise<void>((done) => {
    const worker = new Worker(new URL('./card-worker.ts', import.meta.url), {
      type: 'module',
    })
    const finish = () => {
      window.clearTimeout(timer)
      worker.terminate()
      done()
    }
    const timer = window.setTimeout(finish, CARD_PATIENCE_MS)
    worker.addEventListener('message', finish)
    worker.addEventListener('error', finish)
  })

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

function setSampling(
  gl: WebGL2RenderingContext,
  { edge, shrunk, enlarged }: { edge: number; shrunk: number; enlarged: number }
) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, shrunk)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, enlarged)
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
  setSampling(gl, {
    edge: repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE,
    shrunk: levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    enlarged: gl.LINEAR,
  })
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
export class Sheet extends NumbersBetweenTicks implements Texture {
  readonly texture: WebGLTexture
  readonly height: number
  private gl: WebGL2RenderingContext

  constructor(gl: WebGL2RenderingContext, width: number, height: number) {
    super(width, height)
    this.gl = gl
    this.height = height
    this.texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height)
    setSampling(gl, {
      edge: gl.CLAMP_TO_EDGE,
      shrunk: gl.NEAREST,
      enlarged: gl.NEAREST,
    })
  }

  /** Sends the numbers of the moment between the last two ticks. */
  send(rows: number, share: number) {
    if (rows === 0) return
    this.mixRows(rows, share)
    const { gl, width, mixed } = this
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
