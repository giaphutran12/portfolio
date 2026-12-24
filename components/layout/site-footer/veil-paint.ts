import { Brush, GLSL_NOISE, SQUARE } from './gl'
import { clamp } from './numbers'
import { CLOSES, OPENS, WAYS, type Way } from './veil-ways'

const VERTEX = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const fragmentOf = (way: Way) => `#version 300 es
precision highp float;
uniform vec2 size, from, to;
uniform float now, closed, opened;
out vec4 color;

const vec3 GOLD = vec3(0.79, 0.62, 0.4);
const vec3 EMBER = vec3(0.9, 0.52, 0.2);

vec2 share, p, whole, a, b;
float reach, r, grain, turn;
float cover = 0.0;
vec3 paint = vec3(0.0);
vec3 shine = vec3(0.0);
${GLSL_NOISE}

float cloud(vec2 p) {
  return noise(p) * 0.5 + noise(p * 2.1 + 7.3) * 0.27
       + noise(p * 4.4 + 3.1) * 0.15 + noise(p * 9.1) * 0.08;
}

mat2 turned(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, -s, s, c);
}

/** Clouds that come out of one spot and fly past the eye. */
float rush(vec2 p, float time) {
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float phase = fract(time + float(i) / 3.0);
    vec2 q = turned(phase * 0.5) * p * mix(6.5, 0.9, phase) + float(i) * 17.0;
    sum += cloud(q + cloud(q * 0.7) * 0.9) * sin(phase * 3.14159);
  }
  return clamp(sum / 2.0 * 1.25 - 0.1, 0.0, 1.0);
}

float coverOf(float closing, float opening) {
  return opened > 0.0 ? opening : closing;
}

float clearing(float rest, float soft) {
  return smoothstep(0.0, soft, rest - mix(-soft, 1.0, opened));
}

void lookFrom(vec2 frag) {
  float unit = min(size.x, size.y);
  share = frag / size;
  p = frag / unit;
  whole = size / unit;
  a = from * whole;
  b = to * whole;
  reach = length(max(a, whole - a)) + 0.8;
  r = length(p - a);
  grain = 0.94 + 0.12 * hash(floor(frag * 0.75) + floor(now * 24.0));
  turn = smoothstep(-0.35, 0.45, now - ${CLOSES.toFixed(2)});
}
${WAYS[way]}

void main() {
  lookFrom(vec2(gl_FragCoord.x, size.y - gl_FragCoord.y));
  drawVeil();

  /** The drawings rise out of the black of the page, and so does the veil. */
  float dawn = smoothstep(0.0, size.y > size.x ? 0.3 : 0.16, share.y);
  paint = mix(vec3(0.039, 0.039, 0.031), paint, dawn);
  shine *= dawn;

  float light = clamp(max(shine.r, max(shine.g, shine.b)), 0.0, 1.0);
  color = vec4(paint * cover * (1.0 - light * 0.5) + shine, min(1.0, cover + light));
}`

export interface Spot {
  x: number
  y: number
}

/** The veil between two scenes. Spots are shares of the stage. */
export interface Veil {
  draw: (now: number) => void
  end: () => void
}

/** Null where the browser has no WebGL: the scenes fade into each other. */
export function veilOn(
  canvas: HTMLCanvasElement,
  way: Way,
  from: Spot,
  to: Spot
): Veil | null {
  const brush = Brush.on(canvas, 'veil', VERTEX, fragmentOf(way), false)
  if (!brush) return null
  const { gl } = brush
  brush.feed({ corner: 2 })(SQUARE)
  brush.set({
    size: [canvas.width, canvas.height],
    from: [from.x, from.y],
    to: [to.x, to.y],
  })
  /** The way into the flame, or the window, is seen before it is covered. */
  const late = way === 'chess' || way === 'parley' ? 0.46 : 0.25
  return {
    draw: (now) => {
      brush.clear()
      brush.set({
        now: [now],
        closed: [clamp((now / CLOSES - late) / (0.97 - late))],
        opened: [clamp((now - CLOSES) / OPENS)],
      })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    end: () => brush.end(),
  }
}
