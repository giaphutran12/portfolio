export interface Target {
  texture: WebGLTexture
  frame: WebGLFramebuffer
  width: number
  height: number
}

export interface DoubleTarget {
  read: Target
  write: Target
  swap: () => void
}

/** Two numbers per cell, or four. */
export type Cells = 'pair' | 'four'

export type Values = Record<string, number | number[] | Target>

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

  use(values: Values) {
    const { gl } = this
    gl.useProgram(this.program)
    let unit = 0
    for (const [name, value] of Object.entries(values)) {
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

/** Half floats. EXT_color_buffer_float promises that these can be drawn on. */
export function makeTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  cells: Cells = 'pair'
): Target {
  const texture = gl.createTexture()
  const frame = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, name, value)
  }
  const kind = cells === 'pair' ? gl.RG16F : gl.RGBA16F
  gl.texStorage2D(gl.TEXTURE_2D, 1, kind, width, height)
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

export function makeDouble(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  cells: Cells = 'pair'
): DoubleTarget {
  const pair: DoubleTarget = {
    read: makeTarget(gl, width, height, cells),
    write: makeTarget(gl, width, height, cells),
    swap: () => {
      const { read } = pair
      pair.read = pair.write
      pair.write = read
    },
  }
  return pair
}

export function dropTarget(gl: WebGL2RenderingContext, target: Target) {
  gl.deleteTexture(target.texture)
  gl.deleteFramebuffer(target.frame)
}

export function dropDouble(gl: WebGL2RenderingContext, pair: DoubleTarget) {
  dropTarget(gl, pair.read)
  dropTarget(gl, pair.write)
}

export const texelOf = ({ width, height }: Target) => [1 / width, 1 / height]

/** Runs the program in use over all of `target`, or the bound canvas. */
export function fill(gl: WebGL2RenderingContext, target: Target | null) {
  if (target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame)
    gl.viewport(0, 0, target.width, target.height)
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}
