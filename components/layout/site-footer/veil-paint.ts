import { programOf } from './gl'

/** How one scene gives way to the next, by the scene it starts from. */
export const WAYS = {
  /** Into the flame. A gust throws up dust, and it settles on the next scene. */
  chess: 0,
  /** Into the one lit window. Its light comes out, and petals with it. */
  parley: 1,
  /** A black cloak sweeps past. */
  around: 2,
  /** The light on the cross grows until it is a morning sky. */
  upright: 3,
  /** The glint on the mask stays alone in the dark, and becomes the lamp. */
  baldwin: 4,
} as const

export type Way = keyof typeof WAYS

/** So long the veil closes, and so long it takes to open again, in seconds. */
export const CLOSES = 2.2
export const OPENS = 3

const VERTEX = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 from;
uniform vec2 to;
uniform float now;
uniform float closed;
uniform float opened;
uniform int way;
out vec4 color;

const vec3 GOLD = vec3(0.79, 0.62, 0.4);
const vec3 EMBER = vec3(0.9, 0.52, 0.2);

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

/** Bright grains in loose cells, drawn long the way they fly. */
float grains(vec2 p, float density) {
  vec2 cell = floor(p);
  vec2 spot = fract(p) - 0.5;
  float dice = hash(cell + 3.7);
  vec2 off = (vec2(hash(cell), hash(cell + 9.1)) - 0.5) * 0.6;
  float near = 1.0 - smoothstep(0.0, 0.16, length(spot - off));
  return near * step(1.0 - density, dice);
}

/** Petals of one layer: they fly along, and turn over as they go. */
vec4 petals(vec2 p, float seed, float density, float soft) {
  vec2 cell = floor(p);
  vec2 spot = fract(p) - 0.5;
  float dice = hash(cell + seed);
  if (dice > density) return vec4(0.0);
  float other = hash(cell + seed + 5.9);
  vec2 off = (vec2(hash(cell + seed + 1.3), other) - 0.5) * 0.4;
  float spin = now * (1.2 + other * 2.6) + other * 40.0;
  vec2 q = turned(spin * 0.5 + other * 9.0) * (spot - off);
  float tilt = 0.3 + 0.7 * abs(cos(spin));
  q /= mix(0.09, 0.15, other) * vec2(1.0, tilt);
  /** Narrow where it hung on the flower, wide and notched at the other end. */
  float bend = q.y + 0.28 * q.x * q.x;
  float wide = 0.62 + 0.3 * q.x;
  float notch = 0.16 * exp(-bend * bend * 14.0) * step(0.0, q.x);
  float edge = length(vec2(q.x + notch, bend / wide));
  float shape = 1.0 - smoothstep(0.92 - soft, 1.0 + soft * 0.4, edge);
  float light = mix(0.46, 0.86, tilt) + 0.2 * q.x - 0.24 * bend;
  /** The ink line of the drawings runs around it, softer the nearer it flies. */
  float line = smoothstep(0.8 - soft, 0.84 + soft * 0.3, edge);
  vec3 paper = vec3(0.82, 0.73, 0.59) * clamp(light, 0.2, 1.0);
  return vec4(mix(paper, vec3(0.03, 0.025, 0.02), line), shape);
}

void main() {
  float unit = min(size.x, size.y);
  vec2 frag = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 share = frag / size;
  vec2 p = frag / unit;
  vec2 whole = size / unit;
  vec2 a = from * whole;
  vec2 b = to * whole;
  vec2 far = max(a, whole - a);
  float reach = length(far) + 0.8;
  float r = length(p - a);
  float grain = 0.94 + 0.12 * hash(floor(frag * 0.75) + floor(now * 24.0));
  float turn = smoothstep(-0.35, 0.45, now - ${CLOSES.toFixed(2)});
  float cover = 0.0;
  vec3 paint = vec3(0.0);
  vec3 shine = vec3(0.0);

  if (way == 0 || way == 1) {
    float burst = rush(p - a, now * (way == 0 ? 0.62 : 0.4));
    vec2 wind = vec2(p.x * 1.25 - now * 1.35, p.y * 2.1 + now * 0.22);
    float across = cloud(wind + vec2(cloud(wind * 0.8 + 4.0), cloud(wind * 0.9)) * 1.1);
    float much = mix(burst, across, turn);
    float closing = smoothstep(0.0, 0.34, closed * reach - r + (burst - 0.5) * 0.7 - 0.02);
    float rest = way == 0
      ? much * 0.45 + share.y * 0.55
      : 1.0 - clamp(length(p - b) / 1.6, 0.0, 1.0) * 0.55 - much * 0.45;
    float opening = smoothstep(0.0, 0.3, rest - mix(-0.3, 1.0, opened));
    cover = opened > 0.0 ? opening : closing * smoothstep(0.0, 0.06, closed);
    float glow = exp(-r * mix(4.5, 1.5, closed)) * (1.0 - turn * 0.85);
    if (way == 0) {
      paint = mix(vec3(0.035, 0.028, 0.02), vec3(0.52, 0.44, 0.33), smoothstep(0.18, 0.85, much));
      paint += EMBER * glow * (0.35 + much) * 0.85;
      vec2 flight = vec2(p.x * 9.0 - now * 17.0, p.y * 60.0 + sin(p.x * 3.0 + now * 2.0) * 1.6);
      float dust = grains(flight, 0.3) + grains(flight * 0.62 + 5.0, 0.22);
      float fire = 0.0;
      vec2 away = p - a;
      vec2 polar = vec2(atan(away.y, away.x) * 9.0, log(length(away) + 0.02) * 3.2 - now * 4.2);
      fire = grains(polar * 1.6, 0.2) * 0.8 + grains(polar * 2.7 + 3.0, 0.2) * 0.6;
      paint += vec3(0.5, 0.43, 0.32) * dust * turn * smoothstep(0.3, 0.75, much) * 1.2;
      shine = EMBER * fire * 1.1 * smoothstep(0.1, 0.4, closed) * (1.0 - turn);
    } else {
      paint = mix(vec3(0.05, 0.035, 0.02), vec3(0.34, 0.24, 0.13), much);
      paint += GOLD * glow * 0.75;
    }
    paint *= grain;
    if (way == 1) {
      float thick = smoothstep(0.25, 0.8, closed) * (1.0 - smoothstep(0.45, 1.0, opened));
      vec2 fly = mix(p - a, p, turn);
      for (int i = 0; i < 4; i++) {
        float layer = float(i);
        float scale = 9.5 - layer * 2.1;
        vec2 q = p * scale + vec2(-now * (2.4 + layer * 1.1), now * (1.1 + layer * 0.35) + sin(now * 1.3 + p.x * 2.0 + layer) * 0.5);
        vec4 one = petals(q, layer * 31.0, (0.16 + 0.3 * thick) * (1.0 - layer * 0.12), 0.06 + layer * 0.09);
        float seen = one.a * smoothstep(0.0, 0.2, thick) * (1.0 - layer * 0.1);
        paint = mix(paint, one.rgb * (0.5 + layer * 0.15), seen);
        cover = max(cover, seen);
      }
    }
  } else if (way == 2) {
    float sway = sin(p.y * 2.6 + now * 2.1) * 0.1 + sin(p.y * 6.1 - now * 3.0) * 0.03;
    float slant = (share.y - 0.5) * -0.5;
    float lead = mix(whole.x + 0.7, -0.9, smoothstep(0.0, 1.0, closed)) + sway + slant;
    float trail = mix(whole.x + 0.9, -0.9, smoothstep(0.0, 1.0, opened)) + sway + slant;
    float edge = opened > 0.0 ? trail - p.x : p.x - lead;
    cover = smoothstep(0.0, 0.012, edge);
    float swept = smoothstep(0.0, 1.0, closed) + smoothstep(0.0, 1.0, opened);
    float along = p.x + swept * (whole.x + 1.7) - sway - slant;
    float fan = along + p.y * 0.12 + 0.09 * sin(p.y * 1.9 + now * 1.3);
    float wave = fan * 6.0 + sin(p.y * 1.7 + now * 1.6) * 0.5;
    float fold = 0.5 + 0.5 * sin(wave + 0.8 * sin(wave * 0.43 + 1.0));
    float deep = 0.5 + 0.5 * sin(wave * 2.3 + 0.7);
    float light = pow(fold, 5.0) * (0.7 + 0.3 * deep) + pow(deep, 14.0) * fold * 0.4;
    paint = vec3(0.016, 0.013, 0.01) + vec3(0.17, 0.135, 0.09) * light;
    paint += GOLD * 0.3 * exp(-abs(edge) * 60.0);
    paint *= grain * (0.75 + 0.25 * (1.0 - share.y));
    if (closed + opened < 0.02) cover = 0.0;
  } else if (way == 3) {
    vec2 toward = (p - a) / max(r, 0.001);
    float rays = cloud(toward * 2.6 + vec2(now * 0.12, now * 0.2)) * 0.75
               + noise(toward * 8.0 - now * 0.15) * 0.25;
    float haze = cloud(vec2(p.x * 0.9 - now * 0.25, p.y * 1.9 + now * 0.05));
    float much = mix(rays, haze, turn);
    float closing = smoothstep(0.0, 0.75, closed * (reach + 0.5) - r + (rays - 0.5) * 1.3 - 0.1);
    float rest = haze * 0.6 + (1.0 - share.y) * 0.4;
    float opening = smoothstep(0.0, 0.5, rest - mix(-0.5, 1.0, opened));
    cover = opened > 0.0 ? opening : closing * smoothstep(0.0, 0.1, closed);
    paint = mix(vec3(0.2, 0.15, 0.09), vec3(0.6, 0.5, 0.35), much);
    paint += vec3(0.4, 0.33, 0.22) * exp(-r * 2.0) * (1.0 - turn);
    paint *= grain;
    float star = exp(-r * 7.0) * 0.8 * smoothstep(0.0, 0.25, closed) * (1.0 - turn);
    shine = vec3(0.7, 0.6, 0.42) * star;
  } else {
    float closing = smoothstep(-0.25, 0.25, r - mix(reach, -0.3, closed) + (cloud(p * 2.0 + now * 0.3) - 0.5) * 0.3);
    float lit = length((p - b) * vec2(1.0, 1.12));
    float flicker = 1.0 + 0.035 * sin(now * 13.0) + 0.025 * sin(now * 21.0 + 1.0);
    float radius = mix(-0.45, length(max(b, whole - b)) + 0.5, opened * opened) * flicker;
    float opening = smoothstep(-0.02, 0.45, lit - radius);
    cover = opened > 0.0 ? opening : closing;
    paint = vec3(0.012, 0.01, 0.007);
    float move = smoothstep(${(CLOSES - 0.9).toFixed(2)}, ${(CLOSES + 0.55).toFixed(2)}, now);
    vec2 path = mix(a, b, move) - vec2(0.0, sin(move * 3.14159) * 0.16);
    vec2 d = p - path;
    float spark = mix(1.0, 0.55, move) * smoothstep(0.0, 0.3, closed);
    float core = exp(-length(d) * 52.0 / max(spark, 0.01));
    float arms = exp(-abs(d.x) * 220.0) * exp(-abs(d.y) * 17.0 / max(spark, 0.01))
               + exp(-abs(d.y) * 220.0) * exp(-abs(d.x) * 17.0 / max(spark, 0.01));
    float halo = exp(-length(d) * 7.0) * 0.3;
    vec3 tone = mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.72, 0.4), move);
    float ends = 1.0 - smoothstep(0.12, 0.42, opened);
    shine = tone * (core * 1.4 + arms * 0.8 * (1.0 - move) + halo) * spark * ends;
  }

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

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Null where the browser has no WebGL: the scenes fade into each other. */
export function veilOn(
  canvas: HTMLCanvasElement,
  way: Way,
  from: Spot,
  to: Spot
): Veil | null {
  const gl = canvas.getContext('webgl2', { antialias: false })
  if (!gl) return null
  const program = programOf(gl, {
    name: 'veil',
    vertex: VERTEX,
    fragment: FRAGMENT,
  })
  if (!program) return null
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  )
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const [nowAt, closedAt, openedAt] = [at('now'), at('closed'), at('opened')]
  /** The way into the flame, or the window, is seen before it is covered. */
  const late = way === 'chess' || way === 'parley' ? 0.46 : 0.25
  gl.viewport(0, 0, canvas.width, canvas.height)
  return {
    draw: (now) => {
      gl.useProgram(program)
      gl.uniform2f(at('size'), canvas.width, canvas.height)
      gl.uniform2f(at('from'), from.x, from.y)
      gl.uniform2f(at('to'), to.x, to.y)
      gl.uniform1i(at('way'), WAYS[way])
      gl.uniform1f(nowAt, now)
      gl.uniform1f(closedAt, clamp((now / CLOSES - late) / (0.97 - late)))
      gl.uniform1f(openedAt, clamp((now - CLOSES) / OPENS))
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
