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

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('no shader')
  gl.shaderSource(shader, `#version 300 es\n${source}`)
  gl.compileShader(shader)
  return shader
}

export class Program {
  readonly gl: WebGL2RenderingContext
  private program: WebGLProgram
  private places = new Map<string, WebGLUniformLocation | null>()

  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.gl = gl
    const program = gl.createProgram()
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex))
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'shader did not link')
    }
    this.program = program
  }

  /** Uniform arrays: numbers, or groups of two or four. */
  lists(values: Record<string, Float32Array>) {
    const { gl } = this
    for (const [name, list] of Object.entries(values)) {
      if (!this.places.has(name)) {
        this.places.set(name, gl.getUniformLocation(this.program, name))
      }
      const place = this.places.get(name) ?? null
      if (name === 'corners') gl.uniform1fv(place, list)
      else if (name === 'bands') gl.uniform2fv(place, list)
      else gl.uniform4fv(place, list)
    }
  }

  use(values: Record<string, number | number[] | Target>) {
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
      } else if (value.length === 2) gl.uniform2fv(place, value)
      else gl.uniform3fv(place, value)
    }
  }
}

export function makeTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number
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
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RG16F,
    width,
    height,
    0,
    gl.RG,
    gl.HALF_FLOAT,
    null
  )
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0
  )
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('half float targets are not supported')
  }
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  return { texture, frame, width, height }
}

export function makeDouble(
  gl: WebGL2RenderingContext,
  width: number,
  height: number
): DoubleTarget {
  const pair: DoubleTarget = {
    read: makeTarget(gl, width, height),
    write: makeTarget(gl, width, height),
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
