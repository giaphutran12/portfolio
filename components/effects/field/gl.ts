export type Size = [width: number, height: number]

/** Something to draw on. The canvas has no frame of its own. */
export interface Area {
  frame: WebGLFramebuffer | null
  width: number
  height: number
}

/** Two numbers per cell, or four. */
export type Cells = 'pair' | 'four'

export type Values = Record<string, number | number[] | Target | DoubleTarget>

/** COMPLETION_STATUS_KHR, from KHR_parallel_shader_compile. */
const COMPLETION_STATUS = 0x91b1
/** How often to look away first, where a browser cannot say it is done. */
const BLIND_LOOKS = 8

const FULL_SCREEN = `
out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const FULL_SCREEN_HEAD = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform vec2 texel;
struct Near { vec4 left; vec4 right; vec4 above; vec4 below; };
Near near(sampler2D from) {
  return Near(
    texture(from, uv - vec2(texel.x, 0.0)), texture(from, uv + vec2(texel.x, 0.0)),
    texture(from, uv + vec2(0.0, texel.y)), texture(from, uv - vec2(0.0, texel.y))
  );
}
`

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('no shader')
  gl.shaderSource(shader, `#version 300 es\n${source}`)
  gl.compileShader(shader)
  return shader
}

/**
 * Compiles beside the drawing. Asking a program how its linking went makes the
 * whole graphics process wait, so `isReady` only asks once it is done.
 */
export class Program {
  readonly gl: WebGL2RenderingContext
  private program: WebGLProgram
  private places = new Map<string, WebGLUniformLocation | null>()
  private canTell: boolean
  private looks = 0
  private isLinked = false

  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.gl = gl
    this.canTell = gl.getExtension('KHR_parallel_shader_compile') !== null
    const program = gl.createProgram()
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex))
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment))
    gl.linkProgram(program)
    this.program = program
  }

  /** Throws when the program turned out broken. */
  isReady(): boolean {
    if (this.isLinked) return true
    const { gl, program } = this
    this.looks += 1
    const isDone = this.canTell
      ? gl.getProgramParameter(program, COMPLETION_STATUS)
      : this.looks > BLIND_LOOKS
    if (!isDone) return false
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const [reason] = (gl.getAttachedShaders(program) ?? [])
        .map((shader) => gl.getShaderInfoLog(shader))
        .filter(Boolean)
      throw new Error(
        reason ?? gl.getProgramInfoLog(program) ?? 'shader did not link'
      )
    }
    this.isLinked = true
    return true
  }

  fill(values: Values, area: Area) {
    const { gl } = this
    this.use(values)
    gl.bindFramebuffer(gl.FRAMEBUFFER, area.frame)
    gl.viewport(0, 0, area.width, area.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  advance(values: Values, pair: DoubleTarget) {
    this.fill(values, pair.write)
    pair.swap()
  }

  use(values: Values) {
    const { gl } = this
    gl.useProgram(this.program)
    let unit = 0
    for (const [name, given] of Object.entries(values)) {
      const value = given instanceof DoubleTarget ? given.read : given
      if (!this.places.has(name)) {
        this.places.set(name, gl.getUniformLocation(this.program, name))
      }
      const place = this.places.get(name) ?? null
      if (typeof value === 'number') gl.uniform1f(place, value)
      else if ('texture' in value) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, value.texture)
        gl.uniform1i(place, unit)
        unit += 1
      } else gl.uniform2fv(place, value)
    }
  }
}

export const fullScreen = (gl: WebGL2RenderingContext, fragment: string) =>
  new Program(gl, FULL_SCREEN, FULL_SCREEN_HEAD + fragment)

const EDGES = [
  ['TEXTURE_MIN_FILTER', 'LINEAR'],
  ['TEXTURE_MAG_FILTER', 'LINEAR'],
  ['TEXTURE_WRAP_S', 'CLAMP_TO_EDGE'],
  ['TEXTURE_WRAP_T', 'CLAMP_TO_EDGE'],
] as const

/** Half floats. EXT_color_buffer_float promises that these can be drawn on. */
export class Target implements Area {
  readonly gl: WebGL2RenderingContext
  readonly texture: WebGLTexture
  readonly frame: WebGLFramebuffer
  readonly width: number
  readonly height: number

  constructor(
    gl: WebGL2RenderingContext,
    [width, height]: Size,
    cells: Cells = 'pair'
  ) {
    this.gl = gl
    this.width = width
    this.height = height
    this.texture = gl.createTexture()
    this.frame = gl.createFramebuffer()
    const kind = cells === 'pair' ? gl.RG16F : gl.RGBA16F
    const flat = gl.TEXTURE_2D
    gl.bindTexture(flat, this.texture)
    for (const [name, value] of EDGES)
      gl.texParameteri(flat, gl[name], gl[value])
    gl.texStorage2D(flat, 1, kind, width, height)
    this.clear()
  }

  get texel(): Size {
    return [1 / this.width, 1 / this.height]
  }

  free() {
    this.gl.deleteTexture(this.texture)
    this.gl.deleteFramebuffer(this.frame)
  }

  private clear() {
    const { gl, texture } = this
    const place = gl.FRAMEBUFFER
    const spot = gl.COLOR_ATTACHMENT0
    gl.bindFramebuffer(place, this.frame)
    gl.framebufferTexture2D(place, spot, gl.TEXTURE_2D, texture, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
}

/** One to read from while the other is written. */
export class DoubleTarget {
  read: Target
  write: Target

  constructor(gl: WebGL2RenderingContext, size: Size, cells?: Cells) {
    this.read = new Target(gl, size, cells)
    this.write = new Target(gl, size, cells)
  }

  swap() {
    const { read, write } = this
    this.read = write
    this.write = read
  }

  free() {
    this.read.free()
    this.write.free()
  }
}
