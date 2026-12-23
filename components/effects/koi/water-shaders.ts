/** The water: brush strokes that fall, run, part and break. */

export const MOST_FISH = 18

const CHANCE = `
float chance(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }`

/** A tongue of the fall, sampled evenly in falling time: x y half seconds. */
const TONGUE = `
uniform sampler2D tongues;
vec4 fallAt(float row, float share) {
  int last = textureSize(tongues, 0).x - 1;
  float place = clamp(share, 0.0, 1.0) * float(last);
  int i = min(int(place), last - 1);
  float t = place - float(i);
  vec4 b = texelFetch(tongues, ivec2(i, int(row)), 0);
  vec4 c = texelFetch(tongues, ivec2(i + 1, int(row)), 0);
  vec4 a = i > 0 ? texelFetch(tongues, ivec2(i - 1, int(row)), 0) : 2.0 * b - c;
  vec4 d = i + 2 <= last ? texelFetch(tongues, ivec2(i + 2, int(row)), 0) : 2.0 * c - b;
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t
    + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}`

/**
 * Water makes room for a body and closes behind it. Worked out backwards, for
 * each pixel: where would this water be if nothing stood in its way?
 */
const PART = `
uniform vec3 swimmers[${MOST_FISH}];
vec2 undisturbed(vec2 spot, out float hole, out float foam) {
  hole = 0.0;
  foam = 0.0;
  for (int i = 0; i < ${MOST_FISH}; i++) {
    vec3 body = swimmers[i];
    if (body.z <= 0.0) break;
    float dy = (spot.y - body.y) / body.z;
    if (dy < -2.6 || dy > 3.4) continue;
    float near = dy < 0.0 ? exp(-dy * dy * 1.3) : exp(-dy * dy * 0.42);
    float room = body.z * sqrt(near);
    float dx = spot.x - body.x;
    float gap = abs(dx) - room;
    hole = max(hole, smoothstep(0.0, -4.0, gap) * smoothstep(0.10, 0.35, near));
    foam = max(foam, smoothstep(0.85, 0.0, gap / body.z) * smoothstep(0.25, 0.8, near));
    spot.x = body.x + sign(dx) * sqrt(max(dx * dx - room * room, 0.0));
  }
  return spot;
}`

const TO_CANVAS = `
uniform vec2 size;
uniform float top;
vec4 toCanvas(vec2 spot) {
  vec2 share = vec2(spot.x, spot.y - top) / size;
  return vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

/** The huge brush: one stroke down a tongue. */
export const CURTAIN_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 who;
layout(location = 2) in vec4 how;
out vec2 spot;
out vec4 bed;
flat out vec4 stroke_;
flat out vec4 wet;
${TONGUE}
${TO_CANVAS}
void main() {
  bed = fallAt(who.x, grid.x);
  spot = vec2(bed.x + grid.y * (bed.z * 1.3 + 52.0), bed.y);
  stroke_ = vec4(who.yzw, bed.w);
  wet = how;
  bed.w = grid.x;
  gl_Position = toCanvas(spot);
}`

export const CURTAIN_FRAGMENT = `
in vec2 spot;
in vec4 bed;
flat in vec4 stroke_;
flat in vec4 wet;
uniform sampler2D brush;
uniform float clock;
out vec4 color;
${PART}
void main() {
  float hole, foam;
  vec2 from = undisturbed(spot, hole, foam);
  float lane = (from.x - bed.x) / max(bed.z, 1.0);
  float v = (lane - stroke_.x) / stroke_.y;
  if (abs(v) > 1.35) discard;
  float seed = stroke_.z, t = bed.w, load = wet.x, near = wet.w, scale = wet.z;
  float when = t * stroke_.w - clock * mix(0.55, 1.0, near);
  float wide = lane * scale;
  vec4 coarse = texture(brush, vec2(when * 0.36 + seed * 7.0, wide * 0.0021 + seed * 3.1));
  vec4 thin = texture(brush, vec2(when * 0.62 + seed * 3.0, wide * 0.0056 + seed * 5.7));
  vec4 lines = texture(brush, vec2(when * 0.13 + seed * 1.7, wide * 0.0037 + seed * 2.9));
  float surge = textureLod(brush, vec2(when * 0.27 + seed, wide * 0.0010 + seed * 2.3), 3.5).g;
  float hair = coarse.r * 0.58 + thin.r * 0.42;
  float core = 1.0 - pow(min(1.0, abs(v)), 1.7);
  float torn = t + (coarse.r - 0.5) * 0.30 + (surge - 0.5) * 0.12;
  float ends = smoothstep(0.0, 0.05, t) * smoothstep(1.06, 0.84, torn) * smoothstep(1.0, 0.95, t);
  float wetness = load * 0.70 + core * 0.62 + (surge - 0.5) * 0.95 - 0.52 - (1.0 - ends) * 1.15 + foam * 0.9;
  float a = smoothstep(0.0, 0.11, wetness + hair * 0.78 - 0.56);
  float bare = smoothstep(0.20, 0.30, lines.r + (coarse.r - 0.5) * 0.12);
  bare *= mix(smoothstep(0.42, 0.56, texture(brush, vec2(when * 0.09 + seed, wide * 0.0098 + seed)).r), 1.0, smoothstep(0.2, 0.45, near));
  a *= mix(bare, 1.0, foam * 0.8) * (1.0 - hole);
  if (a < 0.01) discard;
  float light = wet.y * mix(0.66, 1.0, smoothstep(0.25, 0.65, hair + wetness * 0.3));
  light = max(light, foam * near);
  color = vec4(clamp(light, 0.0, 1.0), 0.0, 0.0, 1.0) * a;
}`

/** Loose strands: in the river (0), down a tongue (1), thrown off stone (2). */
export const STRAND_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 who;
layout(location = 2) in vec4 how;
uniform float clock;
uniform float run;
uniform vec4 fall;
uniform vec3 mouth;
uniform float strength;
uniform vec4 stones[8];
out vec2 place;
out vec2 spot;
out float cover;
flat out float seed;
flat out float bright;
flat out float wide;
${CHANCE}
${TONGUE}
${TO_CANVAS}

vec2 riverAt(float back) {
  float tall = size.y * 1.8;
  float at = who.y * tall + run * mix(0.72, 1.2, who.w);
  float y = top - size.y * 0.35 + mod(at - top, tall) - back * how.y;
  float slow = y * 0.0031 + who.w * 31.0;
  float x = who.x * size.x + sin(slow) * 34.0 + sin(slow * 2.7 + 1.0) * 11.0;
  for (int i = 0; i < 8; i++) {
    vec4 stone = stones[i];
    if (stone.z <= 0.0) continue;
    float dy = (y - stone.y) / stone.z;
    float dx = x - stone.x;
    float room = stone.z * 1.25 * (dy < 0.0 ? exp(-dy * dy * 0.8) : exp(-dy * dy * 0.06));
    x = stone.x + stone.w * sqrt(dx * dx + room * room);
  }
  float gather = smoothstep(fall.y - 760.0, fall.y - 30.0, y);
  x = mix(x, mouth.x + (who.x - 0.5) * mouth.y * 2.0, gather * gather);
  return vec2(x, y);
}

vec2 tongueAt(float back) {
  vec4 end = fallAt(who.x, 1.0);
  float share = fract(clock * how.x * 0.1 / end.w + who.y) * (1.0 + how.y) - back * how.y;
  vec4 bed = fallAt(who.x, share);
  float turn = floor(clock * how.x * 0.1 / end.w + who.y);
  float lane = (chance(who.w * 91.0 + turn * 1.7) * 2.0 - 1.0) * 1.02;
  return vec2(bed.x + lane * bed.z, bed.y - max(0.0, -share) * 60.0);
}

/** Thrown water: up and out, then down. */
vec2 thrownAt(float back) {
  float life = how.w;
  float now = fract(clock / life + who.w * 7.31) * (life + 0.10) - back * (how.z > 4.0 ? mix(0.10, 0.16, fract(who.w * 5.7)) : mix(0.012, 0.034, fract(who.w * 5.7)));
  now = max(now, 0.0);
  float turn = floor(clock / life + who.w * 7.31);
  float force = how.y * mix(0.7, 1.15, chance(who.w * 53.0 + turn));
  vec2 way = vec2(cos(how.x), sin(how.x));
  return who.xy + way * force * now + vec2(0.0, 480.0 * now * now);
}

void main() {
  float t = grid.x;
  bool isRiver = how.x > 9.5 && how.x < 10.5;
  bool isThrown = how.x < 9.5;
  float e = 0.05;
  vec2 near, far;
  if (isRiver) { spot = riverAt(t); near = riverAt(max(0.0, t - e)); far = riverAt(min(1.0, t + e)); }
  else if (isThrown) { spot = thrownAt(t); near = thrownAt(max(0.0, t - e)); far = thrownAt(min(1.0, t + e)); }
  else { spot = tongueAt(t); near = tongueAt(max(0.0, t - e)); far = tongueAt(min(1.0, t + e)); }
  vec2 way = normalize(near - far + vec2(0.0, 1e-3));
  float full = smoothstep(0.0, 0.16, t + 0.03) * (1.0 - smoothstep(0.45, 1.05, t));
  spot += vec2(-way.y, way.x) * grid.y * how.z * mix(0.35, 1.0, full);
  cover = 1.0;
  if (isRiver) {
    float side = abs(who.x * 2.0 - 1.0);
    cover = how.w * smoothstep(0.0, 0.35, strength - (1.0 - side) * 0.6) * smoothstep(fall.y + 4.0, fall.y - 70.0, spot.y);
  } else if (isThrown) {
    float life = how.w;
    float share = fract(clock / life + who.w * 7.31);
    cover = smoothstep(1.0, 0.55, share) * smoothstep(0.10, 0.30, share) * smoothstep(fall.w + 46.0, fall.w + 6.0, spot.y);
  } else {
    float end = fallAt(who.x, 1.0).y - 60.0 * chance(who.w * 17.0);
    cover = how.w * smoothstep(fall.y - 60.0, fall.y + 10.0, spot.y) * smoothstep(end, end - 70.0, spot.y);
  }
  place = vec2(t, grid.y);
  seed = who.w;
  bright = isThrown ? who.z : (isRiver ? who.z : how.w);
  wide = how.z;
  gl_Position = toCanvas(spot);
}`

export const STRAND_FRAGMENT = `
in vec2 place;
in vec2 spot;
in float cover;
flat in float seed;
flat in float bright;
flat in float wide;
uniform sampler2D brush;
out vec4 color;
${PART}
void main() {
  float hole, foam;
  undisturbed(spot, hole, foam);
  float t = place.x, side = place.y;
  vec4 hair = texture(brush, vec2(t * 0.42 + seed * 5.3, side * wide * 0.0046 + seed * 3.7));
  float rim = 1.0 - smoothstep(0.55, 1.0, abs(side) + (hair.r - 0.5) * 0.7);
  float load = mix(1.0, 0.12, smoothstep(0.1, 1.0, t));
  float dry = smoothstep(0.44, 0.58, hair.r * 0.72 + load * 0.46 - (1.0 - min(cover, 1.0)) * 0.55);
  float a = rim * dry * smoothstep(0.0, 0.25, cover) * (1.0 - hole);
  if (a < 0.01) discard;
  color = vec4(clamp(bright * mix(0.7, 1.1, hair.r), 0.0, 1.0), 0.0, 0.0, 1.0) * a;
}`

/** Marks that stand on their own: drops, axe cuts in the cliff, and mist. */
export const MARK_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 spot;
layout(location = 2) in vec4 look;
out vec2 place;
flat out vec4 kind;
flat out float reach;
${TO_CANVAS}
void main() {
  float c = cos(spot.z), s = sin(spot.z);
  vec2 at = vec2(grid.x * 2.0 - 1.0, grid.y);
  vec2 off = vec2(at.x * spot.w, at.y * look.x);
  place = at;
  kind = look;
  reach = spot.w;
  gl_Position = toCanvas(spot.xy + vec2(off.x * c - off.y * s, off.x * s + off.y * c));
}`

export const MARK_FRAGMENT = `
in vec2 place;
flat in vec4 kind;
flat in float reach;
uniform sampler2D brush;
uniform float isMist;
out vec4 color;
void main() {
  float seed = fract(kind.y * 7.31);
  float bright = floor(kind.y) / 100.0;
  if (isMist > 0.5) {
    vec2 at = vec2(place.x, place.y);
    float bend = textureLod(brush, at * 0.06 + vec2(seed, seed * 3.0), 4.0).g - 0.5;
    vec2 torn = vec2(at.x * 0.10, at.y * 0.30 + bend * 0.34) + vec2(seed * 2.0, seed);
    float wisp = textureLod(brush, torn, 2.6).g;
    float thread = texture(brush, vec2(at.x * 0.16 + seed, at.y * 0.10 + bend * 0.16 + seed * 5.0)).r;
    float edge = (1.0 - smoothstep(0.25, 1.0, abs(at.x) + bend * 0.5)) * (1.0 - smoothstep(0.10, 0.95, abs(at.y) + bend * 0.7));
    edge *= smoothstep(1.0, 0.72, abs(at.x)) * smoothstep(1.0, 0.72, abs(at.y));
    float a = smoothstep(0.42, 0.86, wisp * 0.75 + thread * 0.30 + edge * 0.42 - 0.12) * edge;
    color = vec4(bright, 0.0, 0.0, 1.0) * clamp(a * kind.z * 2.2, 0.0, 0.55);
    return;
  }
  float t = place.x * 0.5 + 0.5;
  vec4 hair = texture(brush, vec2(t * 0.42 + seed * 5.0, place.y * kind.x * 0.0052 + seed));
  float taper = smoothstep(-0.05, 0.16, t) * smoothstep(1.05, 0.62, t);
  float rim = 1.0 - smoothstep(0.5, 1.0, abs(place.y) / max(taper, 0.05) + (hair.r - 0.5) * 0.8);
  float a = rim * smoothstep(0.30, 0.55, hair.r + 0.62 - t * 0.55) * kind.z;
  if (a < 0.01) discard;
  color = vec4(clamp(bright * mix(0.6, 1.15, hair.r), 0.0, 1.0), 0.0, 0.0, 1.0) * a;
}`

/**
 * The rock face, painted once. Blocks with a wet top and a dark foot, each
 * hung with axe cuts: small facets, sharp above, run dry below. Light finds
 * the stone near the water and loses it in the dark at the sides.
 */
export const CLIFF = `
in vec2 uv;
uniform vec2 size;
uniform float top;
uniform vec4 fall;
uniform sampler2D brush;
out vec4 color;
vec2 chance2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float soft(vec2 p) { return textureLod(brush, p, 4.5).g; }
/** Nearest of many scattered middles: its place, its number, gap to the next. */
vec4 facet(vec2 p, float loose, out vec2 key) {
  vec2 cell = floor(p);
  float first = 9.0, second = 9.0;
  vec2 middle = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 near = cell + vec2(float(i), float(j));
    vec2 spot = near + 0.5 + (chance2(near) - 0.5) * loose;
    vec2 off = abs(p - spot);
    float far = max(off.x + off.y * 0.42, off.y * 0.95 + off.x * 0.25);
    if (far < first) { second = first; first = far; middle = spot; key = near; }
    else second = min(second, far);
  }
  return vec4(p - middle, first, second - first);
}
float broken(float x, float seed) {
  float step_ = floor(x);
  float a = chance2(vec2(step_, seed)).x, b = chance2(vec2(step_ + 1.0, seed)).x;
  return mix(a, b, smoothstep(0.78, 1.0, fract(x)));
}
void main() {
  vec2 page = vec2(uv.x * size.x, top + (1.0 - uv.y) * size.y);
  float wide = fall.z - fall.x, deep = fall.w - fall.y;
  float unit = clamp(wide / 760.0, 0.5, 1.2);
  vec2 at = vec2((page.x - fall.x) / wide, (page.y - fall.y) / deep);
  vec2 p = (page - fall.xy) / unit;
  p += (vec2(soft(p / 700.0), soft(p / 700.0 + 0.4)) - 0.5) * 34.0;

  float outside = max(max(0.10 - at.x, at.x - 0.90), 0.0);
  float crag = broken(at.x * 7.3 + 3.0, 4.0) * 0.55 + broken(at.x * 19.0 + soft(vec2(at.x * 0.9, 0.2)) * 3.0, 9.0) * 0.30 + soft(vec2(at.x * 1.3, 0.7)) * 0.5;
  float lip = -0.015 + 0.10 * (0.62 - crag) - 0.20 * smoothstep(0.02, 0.42, outside);
  float foot = 1.03 + 0.05 * broken(at.x * 7.0, 8.0);
  if (at.y < lip || at.y > foot) discard;

  float shelfA = smoothstep(0.275, 0.33, at.x) * smoothstep(0.515, 0.47, at.x) * smoothstep(0.415, 0.425, at.y) * smoothstep(0.80, 0.50, at.y);
  float shelfB = smoothstep(0.69, 0.72, at.x) * smoothstep(0.88, 0.85, at.x) * smoothstep(0.535, 0.545, at.y) * smoothstep(0.80, 0.62, at.y);
  float shelf = max(shelfA, shelfB);

  vec2 bigKey, cutKey;
  mat2 lean = mat2(1.0, 0.10, -0.16, 1.0);
  vec4 block = facet(lean * p / vec2(168.0, 118.0) + 7.0, 0.85, bigKey);
  vec2 luck = chance2(bigKey + 3.7);
  float down = block.y + 0.5 + block.x * (luck.x - 0.5) * 0.7;

  vec2 slant = vec2(p.x + p.y * mix(0.18, 0.46, luck.y), p.y);
  vec4 cut = facet(slant / vec2(23.0, 58.0) + luck * 9.0, 0.95, cutKey);
  vec2 fate = chance2(cutKey + bigKey * 5.0);

  float near = exp(-outside * 3.1);
  float islands = smoothstep(0.44, 0.60, soft(p / 1500.0 + 0.23) + 0.22 * exp(-outside * 7.0));
  float open = near * mix(islands, 1.0, shelf);
  open *= mix(1.0, 0.72, smoothstep(0.1, 0.55, at.x) * smoothstep(0.9, 0.6, at.x) * (1.0 - shelf));
  open *= mix(1.0, 0.55, smoothstep(0.55, 1.0, at.y));

  float hang = smoothstep(0.95, 0.10, down);
  float chosen = smoothstep(0.62, 0.50, fate.x + (1.0 - hang) * 0.75 - open * 0.20);
  float t = cut.y + 0.5;
  vec4 hair = texture(brush, vec2(page.y * 0.0030 + fate.x * 3.0, (slant.x * 0.0062) + fate.y));
  float dry = smoothstep(0.0, 0.10, (1.12 - t) * 0.62 + hair.r * 0.72 - 0.66 + shelf * 0.1);
  float edge = smoothstep(0.02, 0.07, cut.w);
  float cuts = chosen * dry * edge * mix(0.20, 0.86, fate.y * fate.y) * hang;

  float cutFace = edge * step(0.26, fate.x) * mix(0.55, 1.0, fate.y) * smoothstep(0.18, 0.34, hair.r);
  float crest = step(0.05, down) * step(down, 0.09 + 0.17 * fate.x) * step(0.34, luck.x) * cutFace;
  float rim = step(at.y, lip + 0.010 + 0.026 * fate.x) * step(0.22, chance2(vec2(floor(at.x * 23.0), 5.0)).x) * cutFace * exp(-outside * 5.0);
  float shelfC = step(0.462, at.x) * step(at.x, 0.612) * smoothstep(0.310, 0.316, at.y) * smoothstep(0.52, 0.34, at.y);
  float ledge = max(
    step(0.5, shelfA) * step(at.y, 0.436 + 0.022 * fate.y),
    max(step(0.5, shelfB) * step(at.y, 0.553 + 0.018 * fate.y), step(0.5, shelfC) * step(at.y, 0.328 + 0.02 * fate.y))) * edge * mix(0.6, 1.0, fate.x);
  open = max(open, shelfC);

  float tone = max(cuts, crest * 0.9 * mix(0.6, 1.0, luck.y)) * open;
  tone = max(tone, rim * 0.95);
  tone = max(tone, ledge * 0.9);
  tone *= smoothstep(foot, foot - 0.10, at.y);
  float body = smoothstep(lip, lip + 0.004, at.y) * smoothstep(foot, foot - 0.04, at.y);
  color = vec4(tone, 0.0, 0.0, 1.0) * body;
}`

/** Broken water: a churning white mass with bitten edges. */
export const FOAM_FRAGMENT = `
in vec2 place;
flat in vec4 kind;
uniform sampler2D brush;
uniform float clock;
out vec4 color;
void main() {
  float seed = fract(kind.y * 7.31), bright = floor(kind.y) / 100.0;
  vec2 roll = vec2(seed * 3.0, clock * mix(0.05, 0.11, seed));
  float big = textureLod(brush, place * vec2(0.17, 0.12) + roll, 3.4).g;
  float mid = textureLod(brush, place * vec2(0.42, 0.30) + roll * 1.9 + 0.3, 2.0).g;
  float bits = texture(brush, place * vec2(0.62, 0.5) + roll * 2.6).b;
  float far = length(vec2(place.x, place.y * mix(1.0, 1.35, step(place.y, 0.0))));
  float wall = smoothstep(0.55, 1.0, max(abs(place.x), abs(place.y)));
  float mass = 0.92 - far + (big - 0.5) * 1.10 + (mid - 0.5) * 0.95 + (bits - 0.5) * 0.55 - wall * 1.6;
  float a = smoothstep(0.26, 0.34, mass) * smoothstep(0.95, 0.30, place.y + (mid - 0.5) * 0.8);
  if (a < 0.01) discard;
  float hollow = smoothstep(0.36, 0.50, mid + (big - 0.5) * 0.5 + (bits - 0.5) * 0.25 + 0.06);
  color = vec4(clamp(bright * mix(0.10, 1.0, hollow), 0.0, 1.0), 0.0, 0.0, 1.0) * a;
}`

export const COPY = `
in vec2 uv;
uniform sampler2D picture;
uniform vec2 size;
uniform float top;
uniform vec2 place;
uniform vec2 box;
out vec4 color;
void main() {
  vec2 page = vec2(uv.x * size.x, top + (1.0 - uv.y) * size.y);
  vec2 at = (page - place) / box;
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) discard;
  color = texture(picture, vec2(at.x, 1.0 - at.y));
}`

export const PAPER = `
uniform vec2 bands[4];
float paperAt(float y) {
  float paper = 0.0;
  for (int i = 0; i < 4; i++) {
    paper = max(paper, clamp(y - bands[i].x + 0.5, 0.0, 1.0) * clamp(bands[i].y - y + 0.5, 0.0, 1.0));
  }
  return paper;
}`
