import { LEAN, LENGTH } from './cloth'
import { NOISE } from './gl'

/** The eye looks up at the flag a little, so what is further back sinks. */
export const LOOKS_UP = 0.24

export const VERTEX = `#version 300 es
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
export const FRAGMENT = `#version 300 es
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
${NOISE}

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
