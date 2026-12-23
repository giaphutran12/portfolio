import { Program, type Target } from './gl'
import { STRIDE, type Wireframe } from './wireframe'

const PIECES = 4
const CORNERS = (PIECES + 1) * 2

/** Each span between two points becomes one smooth strip of triangles. */
const VERTEX = `
precision highp float;
layout(location = 0) in vec4 a;
layout(location = 1) in vec4 b;
layout(location = 2) in vec4 c;
layout(location = 3) in vec4 d;
uniform vec2 size;
uniform float ratio;
out float side;
out float heat;
out vec2 place;

vec2 curve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
  return 0.5 * (2.0 * p1 + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t
    + (3.0 * p1 - p0 - 3.0 * p2 + p3) * t * t * t);
}

void main() {
  float t = float(gl_VertexID / 2) / ${PIECES}.0;
  side = gl_VertexID % 2 == 0 ? -1.0 : 1.0;
  if (b.w != c.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 p0 = a.w == b.w ? a.xy : b.xy;
  vec2 p3 = d.w == c.w ? d.xy : c.xy;
  vec2 here = curve(p0, b.xy, c.xy, p3, t);
  vec2 ahead = curve(p0, b.xy, c.xy, p3, t + 0.02) - here;
  vec2 across = normalize(vec2(-ahead.y, ahead.x) + 1e-5);
  heat = mix(b.z, c.z, t);
  here += across * side * (0.5 + 0.35 * heat + 1.0 / ratio);
  place = here / size;
  gl_Position = vec4(place.x * 2.0 - 1.0, 1.0 - place.y * 2.0, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
precision highp sampler2D;
in float side;
in float heat;
in vec2 place;
uniform sampler2D smoke;
uniform float ratio;
uniform float strength;
out vec4 color;
void main() {
  float reach = 0.5 + 0.35 * heat + 1.0 / ratio;
  float edge = smoothstep(reach, reach - 1.2 / ratio, abs(side) * reach);
  vec2 lit = texture(smoke, vec2(place.x, 1.0 - place.y)).xy;
  float glow = clamp(heat * 0.55 + lit.x * 0.25 + lit.y * 0.6, 0.0, 1.0);
  vec3 tone = mix(vec3(0.784, 0.663, 0.494), vec3(0.92, 0.77, 0.55), glow);
  float alpha = edge * mix(0.2, 0.46, glow) * strength;
  color = vec4(tone * alpha, alpha);
}`

export class Ribbons {
  readonly gl: WebGL2RenderingContext
  private program: Program
  private buffer: WebGLBuffer
  private spans: WebGLVertexArrayObject
  private empty: WebGLVertexArrayObject

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.program = new Program(gl, VERTEX, FRAGMENT)
    this.buffer = gl.createBuffer()
    this.spans = gl.createVertexArray()
    this.empty = gl.createVertexArray()

    const bytes = STRIDE * Float32Array.BYTES_PER_ELEMENT
    gl.bindVertexArray(this.spans)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    for (let place = 0; place < 4; place++) {
      gl.enableVertexAttribArray(place)
      gl.vertexAttribPointer(
        place,
        STRIDE,
        gl.FLOAT,
        false,
        bytes,
        place * bytes
      )
      gl.vertexAttribDivisor(place, 1)
    }
    gl.bindVertexArray(this.empty)
  }

  paint(
    wireframe: Wireframe,
    smoke: Target,
    size: { width: number; height: number; ratio: number },
    strength: number
  ) {
    const { gl } = this
    const points = wireframe.vertices.length / STRIDE
    gl.bindVertexArray(this.spans)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, wireframe.vertices, gl.DYNAMIC_DRAW)
    this.program.use({
      smoke,
      size: [size.width, size.height],
      ratio: size.ratio,
      strength,
    })
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, CORNERS, points - 3)
    gl.bindVertexArray(this.empty)
  }
}
