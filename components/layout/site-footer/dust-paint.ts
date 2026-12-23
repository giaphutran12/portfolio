import { BOX, Dust, NUMBERS } from './dust'
import { type Painter, programOf } from './gl'

/** One piece: a hopping grain is a short stroke, dust is a torn soft cloud. */
export const VERTEX = `#version 300 es
in vec2 corner;
in vec4 where;
in vec4 what;
uniform float wide;
uniform vec2 box;
out vec2 spot;
out float strength;
out vec2 kind;
void main() {
  vec2 axis = where.zw;
  vec2 along = normalize(axis + vec2(0.00001, 0.0));
  vec2 side = vec2(-along.y, along.x) * what.x;
  vec2 place = where.xy + axis * corner.x + side * corner.y;
  spot = corner;
  strength = what.y;
  kind = what.zw;
  vec2 share = vec2(place.x / wide, (place.y - box.x) / box.y);
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

export const FRAGMENT = `#version 300 es
precision highp float;
in vec2 spot;
in float strength;
in vec2 kind;
uniform vec3 paper;
uniform float time;
out vec4 color;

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
}

void main() {
  float round_ = max(0.0, 1.0 - dot(spot, spot));
  float much = round_ * strength;
  if (kind.y > 0.5) {
    vec2 p = spot * vec2(1.7, 1.1) + kind.x * 91.0;
    vec2 curl = vec2(noise(p * 1.6 + time * 0.22), noise(p * 1.6 + 9.0 - time * 0.18));
    float torn = noise(p * 1.9 + curl * 2.2) * 0.62 + noise(p * 4.7 + curl * 2.6) * 0.38;
    much *= round_ * smoothstep(0.3, 0.78, torn);
    much *= 0.82 + 0.36 * hash(floor(gl_FragCoord.xy * 0.75));
  }
  color = vec4(paper * much, much);
}`

/** Dust between the two armies, as the wind lifts it. */
export function dustPainter(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext('webgl2')
  if (!gl) return null
  const program = programOf(gl, {
    name: 'dust',
    vertex: VERTEX,
    fragment: FRAGMENT,
  })
  if (!program) return null
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const [wideAt, boxAt, paperAt, timeAt] = [
    uniform('wide'),
    uniform('box'),
    uniform('paper'),
    uniform('time'),
  ]
  const attribute = (name: string, stride: number, offset: number) => {
    const where = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(where)
    gl.vertexAttribPointer(
      where,
      stride ? 4 : 2,
      gl.FLOAT,
      false,
      stride,
      offset
    )
    gl.vertexAttribDivisor(where, stride ? 1 : 0)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  )
  attribute('corner', 0, 0)
  let dust: Dust | null = null
  let shape = 0
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  attribute('where', NUMBERS * 4, 0)
  attribute('what', NUMBERS * 4, 16)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let time = 0
  return {
    draw: (seconds, { paper }) => {
      time += seconds
      const wide = (canvas.width / canvas.height) * BOX.height
      if (!dust || Math.abs(wide - shape) > 0.02) {
        dust = new Dust(wide)
        shape = wide
      }
      dust.move(seconds)
      const { pieces, count } = dust
      gl.bufferData(
        gl.ARRAY_BUFFER,
        pieces,
        gl.DYNAMIC_DRAW,
        0,
        count * NUMBERS
      )
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(program)
      gl.uniform1f(wideAt, shape)
      gl.uniform1f(timeAt, time)
      gl.uniform2f(boxAt, BOX.top, BOX.height)
      gl.uniform3f(paperAt, ...paper)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
      return true
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
