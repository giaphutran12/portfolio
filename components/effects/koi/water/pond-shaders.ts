import { SCREEN } from '@/components/effects/koi/drawing/brush'
import { PAPER } from './water-shaders'

export { SCREEN }
export const MOST_FLOATS = 12

/** Soft discs, added up: pushes on the water, or drops of ink. */
export const SPLAT_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 spot;
layout(location = 2) in vec4 push;
uniform vec2 size;
out vec2 place;
flat out vec4 force;
void main() {
  place = vec2(grid.x * 2.0 - 1.0, grid.y);
  force = push;
  vec2 share = (spot.xy + place * spot.z) / size;
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

export const SPLAT_FRAGMENT = `
in vec2 place;
flat in vec4 force;
out vec4 color;
void main() {
  float far = dot(place, place);
  if (far > 1.0) discard;
  float soft = (1.0 - far) * (1.0 - far);
  color = vec4((force.xy + place * force.z) * soft, force.w * soft, 1.0);
}`

/**
 * The surface of the page, as a sheet of jelly: xy is how far each spot is
 * pushed aside, zw how fast. Stiff enough that nothing on it ever tears.
 */
export const WAVE = `
in vec2 uv;
uniform sampler2D before;
uniform sampler2D push;
uniform vec2 texel;
uniform float shift;
out vec4 color;
void main() {
  vec2 from = uv - vec2(0.0, shift);
  if (from.y < 0.0 || from.y > 1.0) { color = vec4(0.0); return; }
  vec4 here = texture(before, from);
  vec4 l = texture(before, from - vec2(texel.x, 0.0));
  vec4 r = texture(before, from + vec2(texel.x, 0.0));
  vec4 b = texture(before, from - vec2(0.0, texel.y));
  vec4 t = texture(before, from + vec2(0.0, texel.y));
  vec2 around = 0.25 * (l.xy + r.xy + b.xy + t.xy);
  vec2 speed = here.zw * 0.925 + (around - here.xy) * 0.42 - here.xy * 0.017;
  speed += texture(push, uv).xy * 0.105;
  vec2 way = here.xy + speed;
  way = mix(way, around + speed, 0.12);
  float far = length(way);
  way *= min(1.0, 30.0 / max(far, 1e-3));
  vec2 edge = smoothstep(vec2(0.0), vec2(0.04), uv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - uv);
  color = vec4(way, speed) * edge.x * edge.y;
}`

/** Ink left in the water: carried, spread, thinned out and gone. */
export const TRACE = `
in vec2 uv;
uniform sampler2D before;
uniform sampler2D waves;
uniform sampler2D drops;
uniform sampler2D brush;
uniform vec2 size;
uniform vec2 texel;
uniform float shift;
uniform float clock;
uniform float fall;
out vec4 color;
void main() {
  vec4 wave = texture(waves, uv);
  vec2 curl = textureLod(brush, uv * size / 900.0 + vec2(clock * 0.013, clock * 0.02), 4.0).rg - 0.5;
  curl += (textureLod(brush, uv * size / 460.0 - vec2(clock * 0.02, clock * 0.011), 3.0).gr - 0.5) * 0.6;
  vec2 moved = wave.zw * 1.4 + curl * mix(1.5, 4.0, smoothstep(0.1, 0.8, texture(before, uv).r)) + vec2(0.0, fall);
  vec2 from = uv - vec2(moved.x, -moved.y) / size - vec2(0.0, shift);
  if (from.y < 0.0 || from.y > 1.0) { color = vec4(0.0); return; }
  float here = texture(before, from).r;
  float around = 0.25 * (texture(before, from + vec2(texel.x, 0.0)).r + texture(before, from - vec2(texel.x, 0.0)).r
    + texture(before, from + vec2(0.0, texel.y)).r + texture(before, from - vec2(0.0, texel.y)).r);
  float ink = mix(here, around, 0.16) * 0.978 - 0.0016;
  ink = max(0.0, ink) + texture(drops, uv).z;
  color = vec4(min(ink, 1.6), 0.0, 0.0, 1.0);
}`

/** Where the water must stay quiet: words, films, buttons. Never a body. */
export const QUIET_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 box;
layout(location = 2) in vec4 more;
uniform vec2 size;
out vec2 place;
flat out vec2 half_;
flat out float soft;
flat out float amount;
void main() {
  soft = more.x;
  amount = more.y;
  half_ = box.zw;
  place = vec2(grid.x * 2.0 - 1.0, grid.y) * (box.zw + soft);
  vec2 share = (box.xy + place) / size;
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

export const QUIET_FRAGMENT = `
in vec2 place;
flat in vec2 half_;
flat in float soft;
flat in float amount;
out vec4 color;
void main() {
  vec2 out_ = max(abs(place) - half_, 0.0);
  color = vec4(amount * smoothstep(1.0, 0.0, length(out_) / soft), 0.0, 0.0, 1.0);
}`

export const FLOATS = `
uniform vec4 floats[${MOST_FLOATS}];
uniform float corners[${MOST_FLOATS}];
float open(vec2 place) {
  float free = 1.0;
  for (int i = 0; i < ${MOST_FLOATS}; i++) {
    vec4 box = floats[i];
    if (box.z <= 0.0) continue;
    vec2 q = abs(place - box.xy) - box.zw + corners[i];
    float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corners[i];
    free *= smoothstep(-0.5, 0.5, far);
  }
  return free;
}`

/** Loose ink, torn into wisps: how much of it covers this spot. */
export const WISPS = `
float inkLeft(sampler2D trace, sampler2D brush, vec2 uv, vec2 page, vec2 size, float clock) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float plain = texture(trace, uv).r;
  float broad = textureLod(trace, uv, 0.0).r;
  if (plain + broad < 0.004 && textureLod(trace, uv + 20.0 / size, 0.0).r < 0.004) return 0.0;
  vec2 slow = vec2(clock * 0.011, -clock * 0.017);
  vec2 big = textureLod(brush, page / 640.0 + slow, 3.5).gg - 0.5;
  big.y = textureLod(brush, page / 640.0 - slow + 0.37, 3.5).g - 0.5;
  vec2 mid = vec2(textureLod(brush, page / 230.0 + slow * 2.0, 2.5).g, textureLod(brush, page / 230.0 + 0.61, 2.5).g) - 0.5;
  float thin = 1.0 - smoothstep(0.1, 0.9, plain);
  vec2 torn = (big * vec2(74.0, 96.0) + mid * 40.0) * mix(0.35, 1.0, thin);
  float ink = textureGrad(trace, uv + torn / size, dx, dy).r;
  float vein = textureLod(brush, (page + torn * 2.2) / vec2(420.0, 300.0), 2.0).g;
  return ink * mix(0.35, 1.5, smoothstep(0.30, 0.72, vein));
}`

export const INKS = `
/** The real colour of every light section: cream is not the only one. */
uniform vec3 grounds[4];
vec3 groundAt(float y) {
  vec3 ground = vec3(0.039, 0.039, 0.031);
  for (int i = 0; i < 4; i++) {
    float inside = clamp(y - bands[i].x + 0.5, 0.0, 1.0) * clamp(bands[i].y - y + 0.5, 0.0, 1.0);
    ground = mix(ground, grounds[i], inside);
  }
  return ground;
}
vec3 inkAt(float paper) { return mix(vec3(0.965, 0.945, 0.902), vec3(0.047, 0.043, 0.039), paper); }
const vec3 RED = vec3(0.86, 0.13, 0.08);`

/** The soft shadow of the bodies on the page: its colour, and how much. */
export const SHADE = `
uniform vec2 shade;
uniform float shadeSoft;
vec4 shadeAt(sampler2D ink, vec2 uv, vec2 size, float paper) {
  vec2 from = uv - vec2(shade.x, -shade.y) / size;
  vec2 wide = exp2(shadeSoft) * 0.9 / vec2(textureSize(ink, 0));
  float dark = 0.25 * (textureLod(ink, from + wide * vec2(1.0, 0.4), shadeSoft).a
    + textureLod(ink, from + wide * vec2(-0.4, 1.0), shadeSoft).a
    + textureLod(ink, from + wide * vec2(-1.0, -0.4), shadeSoft).a
    + textureLod(ink, from + wide * vec2(0.4, -1.0), shadeSoft).a);
  dark *= dark * (3.0 - 2.0 * dark);
  return vec4(mix(vec3(0.0), vec3(0.23, 0.17, 0.11), paper), dark * mix(0.5, 0.20, paper));
}`

/** Everything together, laid over the page. */
export const COMPOSE = `
in vec2 uv;
uniform sampler2D ink;
uniform sampler2D water;
uniform sampler2D trace;
uniform sampler2D waves;
uniform sampler2D quiet;
uniform sampler2D brush;
uniform vec2 size;
uniform float top;
out vec4 color;
uniform float clock;
uniform float tidy;
${PAPER}
${FLOATS}
${INKS}
${WISPS}
${SHADE}
vec4 under(vec4 below, vec3 paint, float a) {
  return vec4(paint * a, a) + below * (1.0 - a);
}
void main() {
  vec2 place = vec2(uv.x, 1.0 - uv.y) * size;
  vec2 page = vec2(place.x, place.y + top);
  vec2 fall = vec2(shade.x, -shade.y) / size;
  /** Taken before any way out: past one the card can no longer tell them. */
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 px = dFdx(page), py = dFdy(page);
  vec2 wave = texture(waves, uv).xy;
  vec4 w = texture(water, uv + vec2(-wave.x, wave.y) * 0.7 / size);
  /** Most of the page is empty: nothing to work out there. */
  float any = textureLod(ink, uv, 3.0).a + textureLod(ink, uv - fall, shadeSoft + 1.0).a + w.a;
  float left = inkLeft(trace, brush, uv, page, size, clock);
  if (any + left < 0.003) { color = vec4(0.0); return; }
  float free = open(place);
  if (free <= 0.0) { color = vec4(0.0); return; }
  float paper = paperAt(page.y);
  vec3 ground = groundAt(page.y), pen = inkAt(paper);
  vec4 grain = textureGrad(brush, page / 900.0, px / 900.0, py / 900.0);
  float fine = textureGrad(brush, page / 310.0, px / 310.0, py / 310.0).b;

  vec4 result = vec4(0.0);
  float calm = textureGrad(quiet, uv, dx, dy).r;
  float hush = (1.0 - 0.93 * calm) * (1.0 - paper);
  if (w.a > 0.004) {
    float tone = w.r / w.a;
    tone = clamp(tone + (fine - 0.5) * 0.22 * tone * (1.0 - tone), 0.0, 1.0);
    result = under(result, mix(ground, pen, tone), w.a * hush);
  }

  left *= 1.0 - tidy * calm;
  if (left > 0.004) {
    float wash = smoothstep(0.03, 0.55, left + (fine - 0.5) * 0.10);
    float heart = smoothstep(0.40, 0.75, left + (grain.r - 0.5) * 0.35);
    result = under(result, mix(ground, pen, mix(0.42, 1.0, heart)), clamp(wash * 0.62 + heart * 0.38, 0.0, 1.0));
  }

  vec4 fallen = shadeAt(ink, uv, size, paper);
  result = under(result, fallen.rgb, fallen.a);

  vec2 jitter = (vec2(grain.b, fine) - 0.5) * 2.2 / size;
  vec4 s = textureGrad(ink, uv + jitter, dx, dy);
  if (s.a > 0.004) {
    float tone = s.r / s.a, red = s.g / s.a;
    tone = clamp(tone + (fine - 0.5) * mix(0.55, 1.2, paper) * tone * (1.0 - tone), 0.0, 1.0);
    tone = mix(smoothstep(0.10, 0.80, tone), tone, paper);
    float a = smoothstep(0.10, 0.90, s.a + (fine - 0.5) * 0.3 * (1.0 - s.a));
    result = under(result, mix(mix(ground, pen, tone), RED, red), a);
  }
  color = result * free;
}`
