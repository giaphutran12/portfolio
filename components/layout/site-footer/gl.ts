function compile(gl: WebGL2RenderingContext, kind: number, source: string) {
  const shader = gl.createShader(kind)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

/** Returns null where the browser cannot draw it. The still drawing stays. */
export function programOf(
  gl: WebGL2RenderingContext,
  { name, vertex, fragment }: { name: string; vertex: string; fragment: string }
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

export type Color = readonly [number, number, number]

/** The darkest and the lightest tone of a drawing, as its light is now. */
export interface Tones {
  ink: Color
  paper: Color
  /** How much of the picture is black, night and gold right now. */
  shades: Color
}

/** Something drawn in code on top of a still drawing. */
export interface Painter {
  /** False while something it needs is still on its way. */
  draw: (seconds: number, tones: Tones) => boolean
  end: () => void
}
