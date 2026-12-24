/** The water, with the same brush as the fish: white strokes, or nothing. */

import { ON_CANVAS } from './shared-shaders'

/** One copy of a strip: where it stands is `who`, what it is like `how`. */
const COPY = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 who;
layout(location = 2) in vec4 how;
uniform vec2 size;
uniform float top;
out vec2 place;
${ON_CANVAS}
vec4 toCanvas(vec2 spot) { return onCanvas(spot - vec2(0.0, top), size); }`

/** White ink of the brush, or nothing. */
const PAINT = `
in vec2 place;
uniform sampler2D brush;
out vec4 color;
void paint(float a) {
  if (a < 0.01) discard;
  color = vec4(1.0, 0.0, 0.0, 1.0) * a;
}`

/** From the sheet the rail is drawn on to the page, through the camera. */
const CAMERA = `
uniform vec3 shot;
uniform vec2 origin;
vec2 seen(vec2 spot) { return origin + (spot - shot.xy) * shot.z; }`

/** Strands of the river before the fall. They run down both sides. */
const STRAND_VERTEX = `
${COPY}
uniform float run;
uniform vec2 mouth;
uniform float strength;
out float cover;
flat out float seed;
flat out float wide;
vec2 riverAt(float back) {
  float tall = size.y * 1.8;
  float at = who.y * tall + run * mix(0.72, 1.2, who.w);
  float y = top - size.y * 0.35 + mod(at - top, tall) - back * how.y;
  float slow = y * 0.0031 + who.w * 31.0;
  return vec2(who.x * size.x + sin(slow) * 34.0 + sin(slow * 2.7 + 1.0) * 11.0, y);
}
void main() {
  float t = grid.x, e = 0.05;
  vec2 spot = riverAt(t);
  vec2 way = normalize(riverAt(max(0.0, t - e)) - riverAt(min(1.0, t + e)) + vec2(0.0, 1e-3));
  float full = smoothstep(0.0, 0.16, t + 0.03) * (1.0 - smoothstep(0.45, 1.05, t));
  spot += vec2(-way.y, way.x) * grid.y * how.z * mix(0.35, 1.0, full);
  float side = abs(who.x * 2.0 - 1.0);
  cover = how.w * smoothstep(0.0, 0.35, strength - (1.0 - side) * 0.6)
    * smoothstep(mouth.x, mouth.y, spot.y);
  place = vec2(t, grid.y);
  seed = who.w;
  wide = how.z;
  gl_Position = toCanvas(spot);
}`

const STRAND_FRAGMENT = `
${PAINT}
in float cover;
flat in float seed;
flat in float wide;
void main() {
  float t = place.x, side = place.y;
  vec4 hair = texture(brush, vec2(t * 0.42 + seed * 5.3, side * wide * 0.0046 + seed * 3.7));
  float rim = 1.0 - smoothstep(0.55, 1.0, abs(side) + (hair.r - 0.5) * 0.7);
  float load = mix(1.0, 0.12, smoothstep(0.1, 1.0, t));
  float dry = smoothstep(0.46, 0.54, hair.r * 0.72 + load * 0.46 - (1.0 - min(cover, 1.0)) * 0.55);
  float a = rim * dry * smoothstep(0.12, 0.20, cover - hair.r * 0.2);
  paint(a);
}`

/** The fall: a few long strokes of a very large dry brush. */
const FALL_VERTEX = `
${COPY}
out float high;
out float page;
flat out vec4 own;
flat out float half_;
${CAMERA}
void main() {
  float t = grid.x;
  high = mix(who.z, who.w, t);
  float open = mix(0.74, 1.10, smoothstep(700.0, 2000.0, high));
  vec2 spot = vec2(1390.0 + who.x * open + grid.y * who.y * 1.7, high);
  place = vec2(t, grid.y * 1.7);
  own = how;
  half_ = who.y;
  page = seen(spot).y;
  gl_Position = toCanvas(seen(spot));
}`

const FALL_FRAGMENT = `
${PAINT}
in float high;
in float page;
uniform float roof;
flat in vec4 own;
flat in float half_;
uniform float clock;
uniform float dry;
void main() {
  float seed = own.x, load = own.z;
  float fallen = high / 92.0 - clock * own.y * 2.1;
  float across_ = place.y * half_;
  float drift = textureLod(brush, vec2(fallen * 0.05 + seed, seed * 3.0), 3.0).g - 0.5;
  across_ += drift * half_ * 0.9;
  vec4 broad = texture(brush, vec2(fallen * 0.34 + seed * 3.1, across_ * 0.011 + seed * 1.7));
  vec4 fine = texture(brush, vec2(fallen * 0.62 + seed * 5.7, across_ * 0.034 + seed * 4.3));
  float surge = textureLod(brush, vec2(fallen * 0.16 + seed, across_ * 0.008 + seed * 2.3), 2.0).g;
  float gap = textureLod(brush, vec2(fallen * 0.075 + seed * 4.0, across_ * 0.003 + seed), 3.0).g;
  vec4 thin = texture(brush, vec2(fallen * 0.22 + seed * 2.9, across_ * 0.088 + seed * 6.1));
  float hair = broad.r * 0.38 + fine.r * 0.34 + thin.r * 0.28;
  float edge = 1.0 - abs(across_ / half_);
  float ends = smoothstep(0.0, 0.20, place.x + (hair - 0.5) * 0.30) * smoothstep(1.0, 0.90, place.x + (hair - 0.5) * 0.16);
  ends *= smoothstep(0.0, 280.0, page - roof + (hair - 0.5) * 260.0);
  float wet = load + min(edge, 0.70) * 1.35 + (surge - 0.5) * 1.5 + (gap - 0.52) * 1.5 - (1.0 - ends) * 1.7 - dry * 1.6;
  float a = smoothstep(0.0, 0.05, wet + hair * 1.9 - 1.72);
  paint(a);
}`

/** Spray at the foot: strokes flung up and out, and drops, over and over. */
const SPRAY_VERTEX = `
${COPY}
uniform float clock;
uniform float dry;
flat out float seed;
out float low;
flat out float share_;
flat out float wide;
${CAMERA}
float chance(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
vec2 flung(vec2 from, float way, float force, float now) {
  return from + vec2(cos(way), sin(way)) * force * now + vec2(0.0, 92.0 * now * now);
}
void main() {
  float t = grid.x, life = how.z;
  float turn = clock / life + who.w * 7.31;
  float share = fract(turn), round_ = floor(turn);
  float now = share * life;
  float long_ = how.w;
  float wild = chance(who.w * 53.0 + round_);
  float way = how.x + (wild - 0.5) * 0.35;
  float force = how.y * mix(0.7, 1.15, chance(who.w * 91.0 + round_ * 1.7));
  float back = max(0.0, now - t * long_);
  float e = 0.012;
  vec2 spot = flung(who.xy, way, force, back);
  vec2 near = flung(who.xy, way, force, back + e), far = flung(who.xy, way, force, max(0.0, back - e));
  vec2 run_ = normalize(near - far + vec2(1e-4, 0.0));
  float full = smoothstep(0.0, 0.30, t + 0.06) * pow(1.0 - t, 0.6) * mix(1.25, 0.4, share);
  spot += vec2(-run_.y, run_.x) * grid.y * who.z * max(0.0, full);
  place = vec2(t, grid.y);
  seed = who.w + round_ * 0.37;
  share_ = share;
  wide = who.z;
  low = spot.y - who.y;
  gl_Position = dry > 0.9 ? vec4(2.0, 2.0, 2.0, 1.0) : toCanvas(seen(spot));
}`

const SPRAY_FRAGMENT = `
${PAINT}
flat in float seed;
in float low;
flat in float share_;
flat in float wide;
uniform float dry;
void main() {
  float t = place.x, side = place.y;
  vec4 hair = texture(brush, vec2(t * 0.30 + seed * 5.0, side * wide * 0.09 + seed * 2.1));
  float rim = 1.0 - smoothstep(0.62, 0.80, abs(side) + (hair.r - 0.5) * 1.5);
  float left = smoothstep(1.0, 0.72, share_ + (hair.r - 0.5) * 0.4) * smoothstep(0.0, 0.06, share_);
  float a = rim * smoothstep(0.42, 0.48, hair.r + 0.55 * left - 0.32 * t) * step(0.05, left) * (1.0 - dry);
  paint(low + (hair.r - 0.5) * 9.0 > 9.0 ? 0.0 : a);
}`

/** The white, churning mass the strokes land in. */
const FOAM_VERTEX = `
${COPY}
flat out float seed;
${CAMERA}
void main() {
  place = vec2(grid.x * 2.0 - 1.0, grid.y);
  seed = how.x;
  gl_Position = toCanvas(seen(who.xy + place * who.zw));
}`

const FOAM_FRAGMENT = `
${PAINT}
flat in float seed;
uniform float clock;
uniform float dry;
void main() {
  vec2 roll = vec2(seed * 3.0 + clock * 0.03, seed + clock * 0.09);
  float big = textureLod(brush, place * vec2(0.42, 0.14) + roll, 3.2).g;
  float mid = textureLod(brush, place * vec2(1.10, 0.34) + roll * 1.7 + 0.3, 1.6).g;
  float bits = texture(brush, vec2(place.x * 0.9 + roll.x, place.y * 0.9 - clock * 0.2)).r;
  float under = place.y > 0.0 ? place.y * 1.5 : -place.y;
  float tongue = textureLod(brush, vec2(place.x * 0.55 + seed * 7.0, clock * 0.05 + seed), 2.6).g;
  under *= place.y > 0.0 ? 1.0 : mix(2.6, 0.62, smoothstep(0.36, 0.66, tongue));
  float mass = 0.86 - length(vec2(place.x, under)) + (big - 0.5) * 1.25 + (mid - 0.5) * 0.9 + (bits - 0.5) * 0.5;
  mass -= smoothstep(0.78, 1.0, max(abs(place.x), abs(place.y))) * 1.4 + dry * 1.6;
  float a = smoothstep(0.30, 0.34, mass) * smoothstep(0.30, 0.36, mid + (big - 0.5) * 0.6 + 0.04);
  paint(a);
}`

/** Drops and strokes of wind that stand on their own. */
const MARK_VERTEX = `
${COPY}
flat out vec4 kind;
void main() {
  float c = cos(who.z), s = sin(who.z);
  vec2 at = vec2(grid.x * 2.0 - 1.0, grid.y);
  vec2 off = vec2(at.x * who.w, at.y * how.x);
  place = at;
  kind = how;
  gl_Position = toCanvas(who.xy + vec2(off.x * c - off.y * s, off.x * s + off.y * c));
}`

const MARK_FRAGMENT = `
${PAINT}
flat in vec4 kind;
void main() {
  float seed = fract(kind.y * 7.31);
  float t = place.x * 0.5 + 0.5;
  vec4 hair = texture(brush, vec2(t * 0.42 + seed * 5.0, place.y * kind.x * 0.0052 + seed));
  float taper = smoothstep(-0.05, 0.16, t) * smoothstep(1.05, 0.62, t);
  float rim = 1.0 - smoothstep(0.5, 0.9, abs(place.y) / max(taper, 0.05) + (hair.r - 0.5) * 0.8);
  float a = rim * smoothstep(0.40, 0.48, hair.r + 0.62 - t * 0.55) * kind.z;
  paint(a);
}`

export const STRAND = [STRAND_VERTEX, STRAND_FRAGMENT] as const
export const FALL = [FALL_VERTEX, FALL_FRAGMENT] as const
export const SPRAY = [SPRAY_VERTEX, SPRAY_FRAGMENT] as const
export const FOAM = [FOAM_VERTEX, FOAM_FRAGMENT] as const
export const MARK = [MARK_VERTEX, MARK_FRAGMENT] as const
