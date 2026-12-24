import { Program, type Target, type Values } from './gl'

const BLENDS = {
  add: ['ONE', 'ONE', 'FUNC_ADD', 'FUNC_ADD'],
  addButDeepestAlpha: ['ONE', 'ONE', 'FUNC_ADD', 'MAX'],
  cover: ['SRC_ALPHA', 'ONE_MINUS_SRC_ALPHA', 'FUNC_ADD', 'FUNC_ADD'],
  brightest: ['ONE', 'ONE', 'MAX', 'MAX'],
} as const

export type Blend = keyof typeof BLENDS

export interface Shape {
  vertex: string
  fragment: string
  corners: number
  inputs: number
  floatsPerInput: number
  floatsPerStrip: number
  blend: Blend
}

export type Area = Pick<Target, 'width' | 'height'> & {
  frame: WebGLFramebuffer | null
}

/** Draws strips straight into the simulation, only where they are. */
export class Strips {
  readonly program: Program
  readonly gl: WebGL2RenderingContext
  private shape: Shape
  private buffer: WebGLBuffer
  private inputs: WebGLVertexArrayObject

  constructor(gl: WebGL2RenderingContext, shape: Shape) {
    this.gl = gl
    this.shape = shape
    this.program = new Program(gl, shape.vertex, shape.fragment)
    this.buffer = gl.createBuffer()
    this.inputs = gl.createVertexArray()
    this.describeInputs()
  }

  draw(values: Values, data: Float32Array, area: Area) {
    const count = this.countIn(data)
    if (count < 1) return
    const { gl } = this
    gl.bindVertexArray(this.inputs)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    this.program.use(values)
    gl.bindFramebuffer(gl.FRAMEBUFFER, area.frame)
    gl.viewport(0, 0, area.width, area.height)
    this.startBlending()
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.shape.corners, count)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  private describeInputs() {
    const { gl, shape } = this
    const { BYTES_PER_ELEMENT } = Float32Array
    const stride = shape.floatsPerStrip * BYTES_PER_ELEMENT
    const inputBytes = shape.floatsPerInput * BYTES_PER_ELEMENT
    gl.bindVertexArray(this.inputs)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    for (let input = 0; input < shape.inputs; input++) {
      const at = input * inputBytes
      gl.enableVertexAttribArray(input)
      gl.vertexAttribPointer(
        input,
        shape.floatsPerInput,
        gl.FLOAT,
        false,
        stride,
        at
      )
      gl.vertexAttribDivisor(input, 1)
    }
    gl.bindVertexArray(null)
  }

  private countIn({ length }: Float32Array) {
    const { inputs, floatsPerInput, floatsPerStrip } = this.shape
    return (length - inputs * floatsPerInput) / floatsPerStrip + 1
  }

  private startBlending() {
    const { gl } = this
    const [from, onto, color, alpha] = BLENDS[this.shape.blend]
    gl.enable(gl.BLEND)
    gl.blendFunc(gl[from], gl[onto])
    gl.blendEquationSeparate(gl[color], gl[alpha])
  }
}
