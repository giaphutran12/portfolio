import { ACROSS, Cloth, DOWN } from './cloth'
import { type Painter, programOf } from './gl'

/** Where the cloth hangs on its canvas, in shares of the height of that. */
export interface Hang {
  x: number
  y: number
  height: number
}

export const VERTEX = `#version 300 es
in vec3 point;
in vec3 normal;
in vec2 place;
uniform vec3 hang;
const float LEAN = 0.033;
uniform vec2 size;
out vec3 turned;
out vec2 cloth;
void main() {
  float across = point.x * 0.95 + point.z * 0.3 + point.y * LEAN;
  float down = point.y + point.z * 0.1;
  vec2 pixel = hang.xy + vec2(across, down) * hang.z;
  vec2 clip = pixel / size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, -point.z * 0.4, 1.0);
  turned = vec3(normal.x * 0.95 - normal.z * 0.3, normal.y, normal.z * 0.95 + normal.x * 0.3);
  cloth = place;
}`

export const FRAGMENT = `#version 300 es
precision highp float;
in vec3 turned;
in vec2 cloth;
uniform vec3 ink;
uniform vec3 paper;
out vec4 color;

float box(vec2 p, vec2 half_) {
  vec2 d = abs(p) - half_;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float cross_(vec2 p, float arm, float thin) {
  return min(box(p, vec2(arm, thin)), box(p, vec2(thin, arm)));
}

float jerusalem(vec2 p) {
  p = abs(p);
  float big = cross_(p, 0.36, 0.052);
  float ends = min(box(p - vec2(0.36, 0.0), vec2(0.026, 0.12)),
                   box(p - vec2(0.0, 0.36), vec2(0.12, 0.026)));
  float small = cross_(p - vec2(0.205), 0.078, 0.023);
  return min(min(big, ends), small);
}

float lines(float along, float dark) {
  float wave = abs(fract(along) - 0.5) * 2.0;
  float soft = fwidth(along) * 2.0;
  float drawn = smoothstep(1.0 - dark - soft, 1.0 - dark + soft, wave);
  return mix(drawn, dark, smoothstep(0.35, 0.9, fwidth(along)));
}

void main() {
  vec3 n = normalize(turned);
  if (n.z < 0.0) n = -n;
  float lit = dot(n, normalize(vec3(0.62, -0.42, 0.66)));
  float light = smoothstep(-0.05, 0.94, lit);
  float wobble = sin(cloth.y * 9.0 + cloth.x * 4.0) * 0.012;
  float fold = lines((cloth.y + wobble + cloth.x * 0.16) * 62.0, clamp((0.8 - light) * 1.05, 0.0, 0.86));
  float deep = lines((cloth.x - cloth.y * 0.5 + wobble) * 52.0, clamp((0.36 - light) * 1.6, 0.0, 0.8));

  float d = jerusalem((cloth - 0.5) * vec2(0.92, 1.0));
  float edge = fwidth(d);
  float inside = 1.0 - smoothstep(-edge, edge, d);
  float outline = 1.0 - smoothstep(0.004, 0.004 + edge * 1.5, abs(d));

  float tone = mix(0.5, 1.0, light);
  tone *= 1.0 - fold * 0.42;
  tone *= 1.0 - deep * 0.45;
  float dye = 0.4 - 0.2 * lines((cloth.x + cloth.y) * 46.0, 0.45);
  tone = mix(tone, tone * dye, inside);
  tone *= 1.0 - outline * 0.75;
  float hem = min(min(cloth.y, 1.0 - cloth.y), 1.0 - cloth.x);
  tone *= 1.0 - 0.6 * (1.0 - smoothstep(0.003, 0.012, hem));
  color = vec4(mix(ink, paper, tone), 1.0);
}`

/** Every grid square as two triangles. */
export function corners(): Uint16Array {
  const all: number[] = []
  for (let down = 0; down < DOWN - 1; down++) {
    for (let across = 0; across < ACROSS - 1; across++) {
      const i = down * ACROSS + across
      all.push(i, i + 1, i + ACROSS, i + 1, i + ACROSS + 1, i + ACROSS)
    }
  }
  return new Uint16Array(all)
}

export function places(): Float32Array {
  const all: number[] = []
  for (let down = 0; down < DOWN; down++) {
    for (let across = 0; across < ACROSS; across++) {
      all.push(across / (ACROSS - 1), down / (DOWN - 1))
    }
  }
  return new Float32Array(all)
}

/** The flag of Jerusalem in the wind. `hang` is asked again for every picture. */
export function flagPainter(
  canvas: HTMLCanvasElement,
  hang: () => Hang
): Painter | null {
  const gl = canvas.getContext('webgl2', { antialias: true })
  if (!gl) return null
  const program = programOf(gl, {
    name: 'flag',
    vertex: VERTEX,
    fragment: FRAGMENT,
  })
  if (!program) return null

  const cloth = new Cloth()
  const feed = (name: string, size: number, data: Float32Array) => {
    const buffer = gl.createBuffer()
    const where = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(where)
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0)
    return () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
    }
  }
  const renewPoints = feed('point', 3, cloth.points)
  const renewNormals = feed('normal', 3, cloth.normals)
  feed('place', 2, places())
  const order = corners()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW)
  gl.enable(gl.DEPTH_TEST)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const [hangAt, sizeAt, inkAt, paperAt] = [
    uniform('hang'),
    uniform('size'),
    uniform('ink'),
    uniform('paper'),
  ]

  return {
    draw: (seconds, { ink, paper }) => {
      cloth.move(seconds)
      const { x, y, height } = hang()
      const tall = canvas.height
      renewPoints()
      renewNormals()
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.useProgram(program)
      gl.uniform3f(hangAt, x * tall, y * tall, height * tall)
      gl.uniform2f(sizeAt, canvas.width, canvas.height)
      gl.uniform3f(inkAt, ...ink)
      gl.uniform3f(paperAt, ...paper)
      gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_SHORT, 0)
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
