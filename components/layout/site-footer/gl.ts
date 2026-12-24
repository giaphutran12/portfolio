import type { Vector } from './vector'

export const GLSL_NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`

/** The darkest and the lightest tone of a drawing, as its light is now. */
export interface Tones {
  ink: Vector
  paper: Vector
}

/** Something drawn in code on top of a still drawing. */
export interface Painter {
  /** False while something it needs is still on its way. */
  draw: (seconds: number, tones: Tones) => boolean
  end: () => void
}

const BYTES = Float32Array.BYTES_PER_ELEMENT
export const SQUARE = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])

function compile(gl: WebGL2RenderingContext, kind: number, source: string) {
  const shader = gl.createShader(kind)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

function programOf(
  gl: WebGL2RenderingContext,
  name: string,
  vertex: string,
  fragment: string
): WebGLProgram | null {
  const program = gl.createProgram()
  const parts = [
    compile(gl, gl.VERTEX_SHADER, vertex),
    compile(gl, gl.FRAGMENT_SHADER, fragment),
  ]
  for (const part of parts) if (part) gl.attachShader(program, part)
  gl.linkProgram(program)
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
  const why = parts.map((part) => part && gl.getShaderInfoLog(part)).join(' ')
  console.warn(`footer: no ${name}, ${why || gl.getProgramInfoLog(program)}`)
  return null
}

export class Brush {
  private constructor(
    readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram
  ) {
    // biome-ignore lint/correctness/useHookAtTopLevel: this is WebGL, not a hook
    gl.useProgram(program)
  }

  /** Returns null where the browser cannot draw it. The still drawing stays. */
  static on(
    canvas: HTMLCanvasElement,
    name: string,
    vertex: string,
    fragment: string,
    antialias = true
  ): Brush | null {
    const gl = canvas.getContext('webgl2', { antialias })
    const program = gl && programOf(gl, name, vertex, fragment)
    return gl && program && new Brush(gl, program)
  }

  feed(sizes: Readonly<Record<string, number>>, isPerCopy = false) {
    const { gl, program } = this
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    const stride =
      Object.values(sizes).reduce((sum, size) => sum + size) * BYTES
    let offset = 0
    for (const [name, size] of Object.entries(sizes)) {
      const where = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(where)
      gl.vertexAttribPointer(where, size, gl.FLOAT, false, stride, offset)
      gl.vertexAttribDivisor(where, isPerCopy ? 1 : 0)
      offset += size * BYTES
    }
    return (data: Float32Array, count = data.length) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW, 0, count)
    }
  }

  set(uniforms: Readonly<Record<string, readonly number[]>>) {
    for (const [name, values] of Object.entries(uniforms)) {
      const place = this.gl.getUniformLocation(this.program, name)
      const kind = `uniform${values.length as 1 | 2 | 3}fv` as const
      this.gl[kind](place, [...values])
    }
  }

  clear() {
    const { gl } = this
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }

  end() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
