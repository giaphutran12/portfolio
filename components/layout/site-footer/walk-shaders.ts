import { STRAND_COUNT, STRAND_POINTS } from './strands'

/** One step of the walk: light in the upper half of the film, body below. */
export const FRAME_VERTEX = `
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

export const FRAME_FRAGMENT = `
in vec2 uv;
uniform sampler2D film;
out vec4 color;
void main() {
  float light = texture(film, vec2(uv.x, min(uv.y * 0.5, 0.499)), -0.6).r;
  float body = texture(film, vec2(uv.x, max(0.5 + uv.y * 0.5, 0.501)), -0.6).r;
  body = smoothstep(0.02, 0.98, body);
  color = vec4(min(light, body), body, 0.0, 1.0);
}`

export const KING_VERTEX = `
uniform vec4 view;
uniform vec4 box;
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 share = (box.xy + uv * box.zw - view.xy) / view.zw;
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

export const KING_FRAGMENT = `
precision highp sampler2DArray;
in vec2 uv;
uniform sampler2DArray frames;
uniform float frame;
uniform float cross;
out vec4 color;
const vec3 INK = vec3(10.0, 10.0, 8.0) / 255.0;
const vec3 CREAM = vec3(239.0, 231.0, 216.0) / 255.0;
const vec3 GOLD = vec3(200.0, 169.0, 126.0) / 255.0;
void main() {
  vec2 seen = texture(frames, vec3(uv, frame)).rg;
  vec3 paper = uv.y < cross ? GOLD : CREAM;
  color = vec4(INK * seen.g + (paper - INK) * seen.r, seen.g);
}`

/** A strand is a broken stroke on its own slow orbit behind the king. */
export const STRAND_VERTEX = `
uniform vec4 looks[${STRAND_COUNT * 2}];
uniform vec4 view;
uniform float clock;
uniform float pixel;
uniform float gap;
out float across;
out float strength;
flat out float wide;
const vec2 HEART = vec2(-10.0, -890.0);

vec2 orbit(vec4 a, vec4 b, float turn) {
  float r = a.x * (1.0
    + 0.012 * sin(turn * 3.0 + b.w + clock * 0.21)
    + 0.006 * sin(turn * 7.0 - b.w * 1.7 - clock * 0.33));
  vec2 place = vec2(cos(turn), sin(turn) * cos(b.x)) * r;
  float c = cos(b.y), s = sin(b.y);
  return HEART + vec2(place.x * c - place.y * s, place.x * s + place.y * c);
}

void main() {
  vec4 a = looks[gl_InstanceID * 2];
  vec4 b = looks[gl_InstanceID * 2 + 1];
  float along = float(gl_VertexID >> 1) / ${STRAND_POINTS - 1}.0;
  float edge = float(gl_VertexID & 1) * 2.0 - 1.0;
  float turn = b.w + clock * b.z / a.x + along * a.y;
  vec2 here = orbit(a, b, turn);
  vec2 way = normalize(orbit(a, b, turn + 0.01) - here);
  float taper = sin(along * 3.14159);
  wide = max(a.z * pow(taper, 0.6), pixel) * 0.5 + pixel;
  float beside = smoothstep(-1000.0, -1060.0, here.y);
  strength = a.w * pow(taper, 0.8)
    * mix(smoothstep(660.0, 590.0, abs(here.x)), smoothstep(gap, gap * 0.8, abs(here.x)), beside)
    * smoothstep(-1528.0, -1440.0, here.y)
    * smoothstep(-250.0, -420.0, here.y);
  across = edge * wide / pixel;
  vec2 share = (here + vec2(-way.y, way.x) * edge * wide - view.xy) / view.zw;
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

export const STRAND_FRAGMENT = `
in float across;
in float strength;
flat in float wide;
uniform float light;
uniform float pixel;
out vec4 color;
void main() {
  float a = strength * light * clamp(wide / pixel - abs(across), 0.0, 1.0);
  color = vec4(vec3(228.0, 196.0, 146.0) / 255.0 * a, a);
}`
