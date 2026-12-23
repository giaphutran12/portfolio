import { type Painter, programOf } from './gl'

export const VERTEX = `#version 300 es
in vec2 corner;
out vec2 place;
void main() {
  place = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

export const FRAGMENT = `#version 300 es
precision highp float;
in vec2 place;
uniform float time;
uniform float wide;
uniform vec3 paper;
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

float cloud(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.28 + noise(p * 4.3 + 1.7) * 0.17;
}

void main() {
  float low = 1.0 - place.y;
  float near = mix(1.9, 0.75, low);
  vec2 p = vec2(place.x * wide * near, low * near);
  float t = time * mix(0.75, 1.0, low);
  float bend = (cloud(vec2(p.x * 0.7 - t * 0.5, time * 0.12)) - 0.5) * 0.34;
  float y = p.y + bend;
  float sheet = cloud(vec2(p.x * 1.1 - t * 1.25, y * 6.5));
  float thread = cloud(vec2(p.x * 2.6 - t * 2.9, y * 26.0));
  float gust = smoothstep(0.34, 0.68, noise(vec2(p.x * 0.42 - t * 0.62, time * 0.09)));
  float veil = smoothstep(0.42, 0.78, sheet);
  float snakes = smoothstep(0.5, 0.74, thread) * smoothstep(0.38, 0.6, sheet);
  float grain = 0.72 + 0.56 * hash(floor(gl_FragCoord.xy * 0.75) + floor(time * 24.0));
  float edge = smoothstep(0.0, 0.3, place.y) * smoothstep(1.0, 0.6, place.y);
  float much = (veil * 0.42 + snakes * 0.85) * grain * mix(0.34, 1.0, gust) * edge;
  color = vec4(paper * much, much);
}`

/** Sand that the wind drives low over the ground, in sheets and threads. */
export function sandPainter(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext('webgl2')
  if (!gl) return null
  const program = programOf(gl, {
    name: 'sand',
    vertex: VERTEX,
    fragment: FRAGMENT,
  })
  if (!program) return null
  const corner = gl.getAttribLocation(program, 'corner')
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  )
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const timeAt = gl.getUniformLocation(program, 'time')
  const wideAt = gl.getUniformLocation(program, 'wide')
  const paperAt = gl.getUniformLocation(program, 'paper')
  let time = 20
  return {
    draw: (seconds, { paper }) => {
      time += seconds
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(program)
      gl.uniform1f(timeAt, time)
      gl.uniform1f(wideAt, canvas.width / canvas.height)
      gl.uniform3f(paperAt, ...paper)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return true
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
