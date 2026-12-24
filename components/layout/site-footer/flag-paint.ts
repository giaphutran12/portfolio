import {
  ACROSS,
  at,
  Cloth,
  CORD,
  CORD_AT,
  DOWN,
  LEAN,
  LENGTH,
  TIED,
} from './cloth'
import { type Color, type Painter, programOf } from './gl'
import { finely, smoother } from './smooth'

/** Where the cloth hangs on its canvas, in shares of the height of that. */
export interface Hang {
  x: number
  y: number
  height: number
}

/** The eye looks up at the flag a little, so what is further back sinks. */
const LOOKS_UP = 0.24

const VERTEX = `#version 300 es
in vec3 point;
in vec3 normal;
in vec3 place;
uniform vec3 hang;
uniform vec2 size;
out vec3 facing;
out vec3 cloth;
out vec3 there;
void main() {
  vec2 pixel = hang.xy + vec2(point.x, point.y - point.z * ${LOOKS_UP}) * hang.z;
  vec2 clip = pixel / size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, -point.z * 0.5, 1.0);
  facing = normal;
  cloth = place;
  there = point;
}`

/**
 * Ivory linen with the cross of Jerusalem, engraved: every shadow is made of
 * ink lines that lie on the cloth and grow wider the darker it is.
 */
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 facing;
in vec3 cloth;
in vec3 there;
uniform vec3 ink;
uniform vec3 paper;
out vec4 color;

const vec3 SUN = vec3(0.285, -0.427, 0.858);
const vec3 EYE = vec3(0.0, ${LOOKS_UP}, 0.97);
const float LONG = ${LENGTH.toFixed(3)};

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

float box(vec2 p, vec2 half_) {
  vec2 q = abs(p) - half_;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

/** Two shapes as one, with a round inner corner. */
float join(float a, float b, float round_) {
  float h = max(round_ - abs(a - b), 0.0) / round_;
  return min(a, b) - h * h * round_ * 0.25;
}

/** Below 0 inside the great cross with a bar on every arm. */
float greatCross(vec2 p) {
  p = abs(p);
  if (p.y > p.x) p = p.yx;
  float arm = box(p, vec2(0.33, 0.045));
  float bar = box(p - vec2(0.33, 0.0), vec2(0.0125, 0.125));
  return join(arm, bar, 0.06);
}

/** Below 0 inside one of the four small crosses, wider at its ends. */
float smallCross(vec2 p) {
  p = abs(abs(p) - 0.178);
  if (p.y > p.x) p = p.yx;
  return max(p.x - 0.072, p.y - 0.014 - p.x * 0.17);
}

/** Lines of ink side by side. So much of the paper is dark. */
float lines(float across, float dark) {
  float soft = fwidth(across);
  float off = abs(fract(across) - 0.5) * 2.0;
  float line = smoothstep(-soft, soft, dark - off) * smoothstep(0.0, 0.12, dark);
  return mix(line, dark, smoothstep(0.3, 0.7, soft));
}

void main() {
  /** Behind the pole when it blows to that side. */
  float pole = there.x - there.y * ${LEAN};
  if (there.z < 0.0 && pole > 0.004 && pole < 0.056) discard;

  vec2 p = cloth.xy;
  float pixel = max(length(dFdx(p)), length(dFdy(p)));
  float grain = noise(p * 90.0);
  float wobble = noise(p * vec2(9.0, 7.0));

  if (cloth.z > 0.0) {
    float side = abs(cloth.z * 2.0 - 3.0);
    color = vec4(mix(paper * 0.9, ink, smoothstep(0.35, 0.75, side)), 1.0);
    return;
  }

  vec3 out_ = normalize(facing);
  bool isBack = !gl_FrontFacing;
  if (isBack) out_ = -out_;
  float light = dot(out_, SUN);
  float dark = clamp(1.0 - smoothstep(-0.12, 0.84, light), 0.0, 1.0);
  dark = clamp(dark + (isBack ? 0.22 : 0.0) + (wobble - 0.5) * 0.12, 0.0, 1.0);

  vec2 fromMiddle = p - vec2(LONG * 0.5, 0.5);
  float rough = (noise(p * 38.0) - 0.5) * 0.003;
  float cross_ = min(greatCross(fromMiddle), smallCross(fromMiddle)) + rough;
  float edge = max(pixel, 0.002);
  float dyed = 1.0 - smoothstep(-edge, edge, cross_);
  float outline = 1.0 - smoothstep(0.0, edge * 1.2, abs(cross_) - 0.0045);

  vec3 tan_ = mix(ink, paper, 0.62);
  vec3 tone = mix(paper, tan_, dark * 0.8 + (grain - 0.5) * 0.1);
  vec3 dye = mix(mix(ink, paper, 0.5), mix(ink, paper, 0.3), dark);
  tone = mix(tone, dye, dyed);

  /** The lines run with the folds: down and away from the pole. */
  float bend = p.x * 1.15 + p.x * p.x * 0.25 - p.y * 0.78;
  float across = bend * 46.0 + (wobble - 0.5) * 2.4;
  float shade = lines(across, clamp(dark * 1.15 - 0.16 + (grain - 0.5) * 0.25, 0.0, 0.8));
  float fine = lines(across * 2.0 + 0.3, dyed * (0.3 + dark * 0.4));
  float deep = lines((p.x * 0.5 + p.y) * 52.0 + wobble * 2.0, clamp(dark * 1.6 - 1.05, 0.0, 0.6));
  tone = mix(tone, ink, shade * mix(0.5, 0.88, dark));
  tone = mix(tone, ink, fine * 0.4);
  tone = mix(tone, ink, deep * 0.8);
  tone = mix(tone, ink, outline * 0.92);

  /** A hem all around. */
  float rim = min(min(p.x, LONG - p.x), min(p.y, 1.0 - p.y));
  float seam = 1.0 - smoothstep(0.0, edge, abs(rim - 0.016) - 0.0012);
  tone = mix(tone, ink, seam * 0.4);

  /** And an ink line where the cloth turns away from the eye. */
  float turned = 1.0 - smoothstep(0.04, 0.3, abs(dot(out_, EYE)));
  tone = mix(tone, ink, turned * 0.75);

  color = vec4(tone, 1.0);
}`

const WIDE = finely(ACROSS)
const HIGH = finely(DOWN)
const CLOTH_POINTS = WIDE * HIGH

/** Every grid square as two triangles, front side to the viewer. */
function clothCorners(): number[] {
  const all: number[] = []
  for (let down = 0; down < HIGH - 1; down++) {
    for (let across = 0; across < WIDE - 1; across++) {
      const i = down * WIDE + across
      all.push(i, i + 1, i + WIDE, i + 1, i + WIDE + 1, i + WIDE)
    }
  }
  return all
}

/** Bits of cord, each a band of a few points: around the pole, and the slack one. */
const CORD_POINTS = 9
const CORD_WIDE = 0.008
const CORDS = TIED.length + 1
const ALL_POINTS = CLOTH_POINTS + CORDS * CORD_POINTS * 2

function cordCorners(): number[] {
  const all: number[] = []
  for (let cord = 0; cord < CORDS; cord++) {
    for (let k = 0; k < CORD_POINTS - 1; k++) {
      const i = CLOTH_POINTS + (cord * CORD_POINTS + k) * 2
      all.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
    }
  }
  return all
}

/** The spot of each point on the flat flag. The third number is 0 on cloth, and 1 to 2 from edge to edge of a cord. */
function places(): Float32Array {
  const all = new Float32Array(ALL_POINTS * 3)
  for (let down = 0; down < HIGH; down++) {
    for (let across = 0; across < WIDE; across++) {
      const i = (down * WIDE + across) * 3
      all[i] = (across / (WIDE - 1)) * LENGTH
      all[i + 1] = down / (HIGH - 1)
    }
  }
  for (let i = CLOTH_POINTS; i < ALL_POINTS; i++) all[i * 3 + 2] = 1 + (i % 2)
  return all
}

interface Spot {
  x: number
  y: number
  z: number
}

/** Lays the cords of this net after the points of the cloth. */
function layCords(net: Float32Array, points: Float32Array) {
  let next = CLOTH_POINTS * 3
  const lay = (from: Spot, to: Spot, sag: number, isInFront: boolean) => {
    const long = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const sideX = (-(to.y - from.y) / long) * CORD_WIDE
    const sideY = ((to.x - from.x) / long) * CORD_WIDE
    for (let k = 0; k < CORD_POINTS; k++) {
      const share = k / (CORD_POINTS - 1)
      const x = from.x + (to.x - from.x) * share
      const z = isInFront ? 0.4 : from.z + (to.z - from.z) * share
      const y =
        from.y +
        (to.y - from.y) * share +
        sag * 4 * share * (1 - share) +
        (isInFront ? z * LOOKS_UP : 0)
      for (const side of [-1, 1]) {
        points[next++] = x + sideX * side
        points[next++] = y + sideY * side
        points[next++] = z
      }
    }
  }
  const spotAt = (point: number): Spot => ({
    x: net[point * 3] as number,
    y: net[point * 3 + 1] as number,
    z: net[point * 3 + 2] as number,
  })
  for (const down of TIED) {
    const knot = spotAt(at(0, down))
    lay(knot, { x: knot.x + 0.058, y: knot.y + 0.012, z: 0 }, 0.006, true)
  }
  const corner = spotAt(at(0, DOWN - 1))
  const ring = { ...CORD_AT, z: 0 }
  const apart = Math.hypot(corner.x - ring.x, corner.y - ring.y, corner.z)
  lay(corner, ring, Math.max(0, CORD - apart) * 0.55, false)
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
  const smooth = smoother(ACROSS, DOWN)
  const feed = (name: string, data: Float32Array) => {
    const buffer = gl.createBuffer()
    const where = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(where)
    gl.vertexAttribPointer(where, 3, gl.FLOAT, false, 0, 0)
    return () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
    }
  }
  const points = new Float32Array(ALL_POINTS * 3)
  const normals = new Float32Array(ALL_POINTS * 3)
  const renewPoints = feed('point', points)
  const renewNormals = feed('normal', normals)
  feed('place', places())
  const order = new Uint16Array([...clothCorners(), ...cordCorners()])
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW)
  gl.enable(gl.DEPTH_TEST)
  // biome-ignore lint/correctness/useHookAtTopLevel: this is WebGL, not a hook
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const [hangAt, sizeAt, inkAt, paperAt] = [
    uniform('hang'),
    uniform('size'),
    uniform('ink'),
    uniform('paper'),
  ]

  const paint = (ink: Color, paper: Color) => {
    const { x, y, height } = hang()
    const tall = canvas.height
    smooth(cloth.points, points)
    smooth(cloth.normals, normals)
    layCords(cloth.points, points)
    renewPoints()
    renewNormals()
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform3f(hangAt, x * tall, y * tall, height * tall)
    gl.uniform2f(sizeAt, canvas.width, canvas.height)
    gl.uniform3f(inkAt, ...ink)
    gl.uniform3f(paperAt, ...paper)
    gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_SHORT, 0)
  }

  return {
    draw: (seconds, { ink, paper }) => {
      if (!cloth.isSettled()) return false
      cloth.move(seconds)
      paint(ink, paper)
      return true
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
