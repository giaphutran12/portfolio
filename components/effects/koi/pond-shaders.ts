import { SCREEN } from './brush'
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

/** Where the page must stay quiet: words, films, buttons. */
export const QUIET_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 box;
layout(location = 2) in vec4 more;
uniform vec2 size;
out vec2 place;
flat out vec2 half_;
flat out float soft;
flat out vec2 amount;
void main() {
  soft = more.x;
  amount = more.yz;
  half_ = box.zw;
  place = vec2(grid.x * 2.0 - 1.0, grid.y) * (box.zw + soft);
  vec2 share = (box.xy + place) / size;
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

export const QUIET_FRAGMENT = `
in vec2 place;
flat in vec2 half_;
flat in float soft;
flat in vec2 amount;
out vec4 color;
void main() {
  vec2 out_ = max(abs(place) - half_, 0.0);
  color = vec4(amount * smoothstep(1.0, 0.0, length(out_) / soft), 0.0, 1.0);
}`

const FLOATS = `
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
const WISPS = `
float inkLeft(sampler2D trace, sampler2D brush, vec2 uv, vec2 page, vec2 size, float clock) {
  float plain = texture(trace, uv).r;
  float broad = textureLod(trace, uv, 0.0).r;
  if (plain + broad < 0.004 && textureLod(trace, uv + 20.0 / size, 0.0).r < 0.004) return 0.0;
  vec2 slow = vec2(clock * 0.011, -clock * 0.017);
  vec2 big = textureLod(brush, page / 640.0 + slow, 3.5).gg - 0.5;
  big.y = textureLod(brush, page / 640.0 - slow + 0.37, 3.5).g - 0.5;
  vec2 mid = vec2(textureLod(brush, page / 230.0 + slow * 2.0, 2.5).g, textureLod(brush, page / 230.0 + 0.61, 2.5).g) - 0.5;
  float thin = 1.0 - smoothstep(0.1, 0.9, plain);
  vec2 torn = (big * vec2(74.0, 96.0) + mid * 40.0) * mix(0.35, 1.0, thin);
  float ink = texture(trace, uv + torn / size).r;
  float vein = textureLod(brush, (page + torn * 2.2) / vec2(420.0, 300.0), 2.0).g;
  return ink * mix(0.35, 1.5, smoothstep(0.30, 0.72, vein));
}`

const INKS = `
vec3 groundAt(float paper) { return mix(vec3(0.039, 0.039, 0.031), vec3(0.937, 0.906, 0.847), paper); }
vec3 inkAt(float paper) { return mix(vec3(0.965, 0.945, 0.902), vec3(0.047, 0.043, 0.039), paper); }`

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
uniform vec2 shade;
uniform float shadeSoft;
uniform sampler2D beast;
/** The camera over the water: how close, how far it moved, and its middle. */
uniform vec4 lens;
uniform float middle;
uniform float dry;
uniform float flash;
out vec4 color;
uniform float clock;
uniform float loud;
uniform float shy;
${PAPER}
${FLOATS}
${INKS}
${WISPS}
vec4 under(vec4 below, vec3 paint, float a) {
  return vec4(paint * a, a) + below * (1.0 - a);
}
void main() {
  vec2 place = vec2(uv.x, 1.0 - uv.y) * size;
  float free = open(place);
  if (free <= 0.0) { color = vec4(0.0); return; }
  float paper = paperAt(place.y + top);
  vec3 ground = groundAt(paper), pen = inkAt(paper);
  vec2 page = vec2(place.x, place.y + top);
  vec4 grain = texture(brush, page / 900.0);
  float fine = texture(brush, page / 310.0).b;
  vec2 wave = texture(waves, uv).xy;
  vec2 bent = vec2(-wave.x, wave.y) / size;

  vec2 heart_ = vec2(size.x * 0.5, middle);
  vec2 under_ = heart_ + (place - heart_ - lens.yz) / lens.x;
  vec2 at = vec2(under_.x, size.y - under_.y) / size;
  float still = 1.0 - lens.w;
  float inside = mix(1.0, smoothstep(0.0, 0.16, 1.0 - at.y) * step(0.0, at.y), lens.w) * (1.0 - dry);

  vec4 result = vec4(0.0);
  vec2 calm = texture(quiet, uv).rg;
  float hush = (1.0 - 0.93 * calm.r * (1.0 - loud)) * (1.0 - paper);
  float behind = calm.g * shy;
  hush *= 1.0 - behind;
  vec4 w = texture(water, at + bent * 0.7 * still) * inside;
  if (w.a > 0.004) {
    float tone = w.r / w.a;
    tone = clamp(tone + (fine - 0.5) * 0.22 * tone * (1.0 - tone), 0.0, 1.0);
    result = under(result, mix(ground, pen, tone), w.a * hush);
  }

  float left = inkLeft(trace, brush, at, page, size, clock) * inside * (1.0 - behind * (1.0 - loud));
  if (left > 0.004) {
    float wash = smoothstep(0.03, 0.55, left + (fine - 0.5) * 0.10);
    float heart = smoothstep(0.40, 0.75, left + (grain.r - 0.5) * 0.35);
    result = under(result, mix(ground, pen, mix(0.42, 1.0, heart)), clamp(wash * 0.62 + heart * 0.38, 0.0, 1.0));
  }

  if (shadeSoft > 0.0) {
    vec2 fall = vec2(shade.x, -shade.y) / size;
    float dark = textureLod(ink, uv - fall, shadeSoft).a;
    result = under(result, mix(vec3(0.0), vec3(0.23, 0.17, 0.11), paper), dark * mix(0.5, 0.26, paper) * (1.0 - behind));
  }

  vec2 jitter = (vec2(grain.b, fine) - 0.5) * 2.2 / size;
  vec4 s = texture(ink, at + jitter) * (1.0 - behind) * inside;
  if (s.a > 0.004) {
    float tone = s.r / s.a, red = s.g / s.a;
    tone = clamp(tone + (fine - 0.5) * mix(0.55, 1.2, paper) * tone * (1.0 - tone), 0.0, 1.0);
    tone = mix(smoothstep(0.10, 0.80, tone), tone, paper);
    float a = smoothstep(0.10, 0.90, s.a + (fine - 0.5) * 0.3 * (1.0 - s.a));
    a = mix(a, s.a, step(0.01, behind));
    result = under(result, mix(mix(ground, pen, tone), ground, red), a);
  }
  vec4 b = texture(beast, uv) * (1.0 - behind);
  result.rgb += (1.0 - result.a) * vec3(0.62, 0.65, 0.72) * flash * 0.16;
  result.a += (1.0 - result.a) * flash * 0.16;
  result.rgb += vec3(w.r) * flash * 0.3;
  result = b + result * (1.0 - b.a);
  color = result * free;
}`

/** A film, seen through the moving surface. Clear where nothing moves. */
export const FILM = `
in vec2 place;
in vec2 local;
uniform sampler2D film;
uniform sampler2D waves;
uniform vec2 size;
uniform vec4 box;
uniform vec2 crop;
uniform float corner;
out vec4 color;
void main() {
  vec2 uv = vec2(place.x, size.y - place.y) / size;
  vec2 wave = texture(waves, uv).xy * 1.25;
  float strength = length(wave);
  float moved = smoothstep(0.15, 0.7, strength);
  if (moved <= 0.0) discard;
  vec2 inside = min(place - box.xy, box.xy + box.zw - place);
  wave *= smoothstep(0.7, 2.6, strength) * smoothstep(0.0, 34.0, min(inside.x, inside.y));
  vec2 q = abs(place - box.xy - box.zw * 0.5) - box.zw * 0.5 + corner;
  float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  float a = smoothstep(0.5, -0.5, far) * moved;
  vec2 from = clamp(local - wave / box.zw, 0.0, 1.0);
  vec3 seen = texture(film, (from - 0.5) * crop + 0.5).rgb;
  float glint = dot(wave, vec2(-0.5, -0.8)) * 0.012;
  color = vec4(clamp(seen + glint, 0.0, 1.0), 1.0) * a;
}`

export const BOX_VERTEX = `
uniform vec2 size;
uniform vec4 box;
out vec2 place;
out vec2 local;
void main() {
  local = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  place = box.xy + local * box.zw;
  gl_Position = vec4(place / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`

/**
 * The words, bent by the surface. Over a body they take the colour of the
 * ground, so they stay readable on white and on black skin alike.
 */
export const WORDS = `
in vec2 place;
in vec2 local;
uniform sampler2D words;
uniform sampler2D waves;
uniform sampler2D ink;
uniform sampler2D trace;
uniform sampler2D brush;
uniform float clock;
uniform vec2 size;
uniform vec4 box;
uniform float top;
uniform float bend;
uniform float blur;
uniform float veil;
uniform sampler2D quiet;
uniform sampler2D beast;
uniform float shy;
out vec4 color;
${PAPER}
${FLOATS}
${INKS}
${WISPS}
void main() {
  float free = open(place);
  if (free <= 0.0) { color = vec4(0.0); return; }
  vec2 uv = vec2(place.x, size.y - place.y) / size;
  vec2 from = local - texture(waves, uv).xy * bend / box.zw;
  vec4 letter = texture(words, from);
  float shown = 1.0 - texture(quiet, uv).g * shy;
  vec4 s = textureLod(ink, uv, 0.0) * shown;
  float big = textureLod(beast, uv, 0.0).a * shown;
  float soft = max(textureLod(ink, uv, mix(0.0, 2.0, veil)).a, textureLod(beast, uv, mix(0.0, 2.0, veil)).a) * shown;
  float body = max(s.a, big);
  float over = s.a > 0.004 ? s.b / s.a * (1.0 - big) : 0.0;
  float paper = paperAt(place.y + top);
  vec3 ground = groundAt(paper), pen = inkAt(paper);
  float covered = body * over * (1.0 - veil);
  vec3 paint = letter.a > 0.004 ? letter.rgb / letter.a : pen;
  float left = inkLeft(trace, brush, uv, vec2(place.x, place.y + top), size, clock);
  float swap = smoothstep(0.40, 0.62, left) * (1.0 - body);
  vec3 seen = mix(paint, ground, swap);
  float near = textureLod(words, from, mix(max(blur - 0.6, 0.0), blur + 1.4, veil)).a;
  float halo = smoothstep(0.01, mix(0.13, 0.14, veil), near) * max(soft, body) * 0.95;
  float a = letter.a * (1.0 - covered);
  vec4 back = vec4(ground, 1.0) * halo * (1.0 - covered);
  color = (vec4(seen * a, a) + back * (1.0 - a)) * free;
}`
