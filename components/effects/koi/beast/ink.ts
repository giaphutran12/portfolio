/**
 * The one brush. Koi and dragon, body, head, legs, fins and hair are all
 * painted with what is in here: flat paint or bare ground, nothing between.
 * Light only decides which of the two a place gets, and the bristles that
 * tear the edge between them are fixed to the skin, so they never crawl.
 */

const CANVAS = `
uniform vec2 size;
uniform float top;
vec4 onCanvas(vec3 spot, float back) {
  vec2 share = vec2(spot.x, spot.y - top) / size;
  return vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, (back - spot.z) / 8192.0, 1.0);
}`

const ALONG = `
vec4 along(sampler2D sheet, int row, float share) {
  int last = textureSize(sheet, 0).x - 1;
  float place = clamp(share, 0.0, 1.0) * float(last);
  int i = min(int(place), last - 1);
  float t = place - float(i);
  vec4 b = texelFetch(sheet, ivec2(i, row), 0);
  vec4 c = texelFetch(sheet, ivec2(i + 1, row), 0);
  vec4 a = i > 0 ? texelFetch(sheet, ivec2(i - 1, row), 0) : 2.0 * b - c;
  vec4 d = i + 2 <= last ? texelFetch(sheet, ivec2(i + 2, row), 0) : 2.0 * c - b;
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t
    + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}
void axes(vec4 near, vec4 far, float roll, out vec3 ahead, out vec3 up, out vec3 side) {
  ahead = normalize(near.xyz - far.xyz);
  vec3 right = normalize(vec3(-ahead.y, ahead.x, 0.0));
  vec3 lift = cross(ahead, right);
  up = lift * cos(roll) + right * sin(roll);
  side = cross(ahead, up);
}`

const PAINT = `
uniform sampler2D brush;
uniform float swell;
out vec4 color;
const vec3 SUN = vec3(-0.300, -0.600, 0.742);
/** Hair hangs in front of its own shade: its light comes from the reader. */
const vec3 FRONT = vec3(-0.176, -0.317, 0.932);
const vec3 LEG_SUN = vec3(-0.150, -0.380, 0.913);
vec4 stroke(vec2 place) { return texture(brush, place); }
/** A torn edge that is one pixel soft, however near the camera is. */
float torn_(float over) { return clamp(over / max(fwidth(over), 1e-5) + 0.5, 0.0, 1.0); }
/** How much paint, how much red, and how much of the ground is covered. */
vec4 lay(float ink, float red, float cover) {
  return vec4(smoothstep(0.10, 0.86, ink), clamp(red, 0.0, 1.0), 0.0, 1.0) * cover;
}
/** Paint where the light falls, bare ground in the folds and underneath. */
float flat_(vec3 n, float open, float bristle, float level, vec3 sun) {
  float lit = dot(n, sun) * 0.5 + 0.5;
  float got = lit * mix(0.42, 1.0, open) + (bristle - 0.5) * 0.26;
  return torn_(got - level);
}
/** From one coat to the other in patches that spread like wet ink. */
float spread_(float share, float noise) {
  return smoothstep(-0.04, 0.04, share * 1.24 - 0.12 - noise);
}`

/** The swept body. Two rows a body: x y z roll, then width depth lean lost. */
export const BODY_VERTEX = `
in vec2 grid;
uniform sampler2D bones;
uniform int row;
uniform float long_;
uniform float swell;
out vec3 normal_;
out vec2 coat;
out float back;
out float lost;
${CANVAS}
${ALONG}
void main() {
  float share = grid.x;
  float e = 0.35 / float(textureSize(bones, 0).x);
  vec4 here = along(bones, row, share);
  vec4 near = along(bones, row, max(0.0, share - e));
  vec4 far = along(bones, row, min(1.0, share + e));
  vec4 girth = along(bones, row + 1, share);
  vec4 before = along(bones, row + 1, max(0.0, share - e));
  vec4 after = along(bones, row + 1, min(1.0, share + e));
  vec3 ahead, up, side;
  axes(near, far, here.w, ahead, up, side);
  float turn = grid.y * 6.2831853;
  float c = cos(turn), s = sin(turn);
  vec2 half_ = max(girth.xy, 0.15) + swell;
  vec3 spot = here.xyz + side * c * half_.x + up * s * half_.y;
  float taper = clamp((before.x - after.x) / max(0.5, distance(near.xyz, far.xyz)), -1.0, 1.0);
  normal_ = normalize(side * c * half_.y + up * s * half_.x - ahead * taper * half_.x);
  coat = vec2(share * long_, grid.y);
  back = s;
  lost = girth.w;
  gl_Position = onCanvas(spot, swell * 4.0);
}`

export const BODY_FRAGMENT = `
in vec3 normal_;
in vec2 coat;
in float back;
in float lost;
uniform float seed;
uniform float patches;
uniform float grown;
uniform float long_;
${PAINT}
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1130) + 0.17);
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 57.31);
}
/** The few broken black strokes that stand for scales, in rows on the skin. */
float marks(float bristle, float clump) {
  float around = coat.y * 9.0;
  float line = floor(around);
  float across_ = fract(around) - 0.5;
  float cut = 0.0;
  for (int i = -1; i <= 1; i++) {
    float row = line + float(i);
    float x = coat.x / 0.68 + mod(row, 2.0) * 0.5 + hash(vec2(row, seed)) * 0.4;
    float k = floor(x);
    float odd = hash(vec2(k, row + seed));
    if (odd < 0.10) continue;
    float t = (x - k - 0.5) * 2.0;
    float wide = mix(0.45, 0.88, hash(vec2(k + 7.0, row)));
    t /= wide;
    if (abs(t) > 1.0) continue;
    float lean = 0.30 * t + 0.34 * t * t;
    float off = across_ - float(i) - lean * 0.62 + (odd - 0.65) * 0.4;
    float blot = stroke(vec2(coat.x * 0.42 + odd, coat.y * 1.3 + odd * 0.3)).g;
    float thick = 0.125 * pow(1.0 - t * t, 0.7) * mix(0.6, 1.25, odd);
    thick *= smoothstep(0.18, 0.40, blot) * (0.35 + 1.25 * bristle) * 1.45;
    cut = max(cut, torn_(thick - abs(off)) * step(0.02, thick));
  }
  return cut;
}
void main() {
  vec4 wide = stroke(coat * vec2(0.13, 1.0) + vec2(seed * 0.37, seed * 0.61));
  vec4 slow = stroke(coat * vec2(0.055, 0.5) + vec2(seed * 0.17, 0.3));
  float dry = wide.r, wet = slow.g;
  float fade = torn_(0.02 - lost + wet * 0.9 - (dry - 0.5) * 0.35);
  if (fade < 0.02) discard;
  if (swell > 0.0) { color = lay(0.0, 0.0, fade); return; }
  vec3 n = normalize(normal_);
  float facing = abs(n.z);

  float patch_ = smoothstep(0.44, 0.52, stroke(vec2(coat.x * 0.13 + seed * 0.7, coat.y * 0.5 + seed * 0.3)).g + patches - 0.5);
  /** The hind part is always white, so the tail never hangs in the dark. */
  patch_ = max(patch_, smoothstep(0.44, 0.60, coat.x / long_ + (dry - 0.5) * 0.3));
  float net = stroke(vec2(coat.x / 1.5, coat.y * 2.0)).a;
  float round_ = smoothstep(-0.25, 0.85, dot(n, normalize(vec3(-0.25, -0.45, 0.85))) + (dry - 0.5) * 0.35);
  float fish = mix(0.10 + 0.20 * net * wet, 1.0 - 0.30 * net * smoothstep(0.35, 0.7, wet), patch_) * mix(0.35, 1.0, round_);
  fish = max(fish, pow(1.0 - facing, 2.0) * 0.6);

  vec4 hair = stroke(vec2(coat.x * 0.085 + seed * 0.3, coat.y * 1.7 + seed * 0.13));
  vec4 fine = stroke(vec2(coat.x * 0.21, coat.y * 2.6 + 0.4));
  vec4 broad = stroke(vec2(coat.x * 0.060 + 0.7, coat.y * 0.62 + 0.11));
  float bristle = hair.r * 0.45 + fine.r * 0.25 + broad.r * 0.30;
  float skin = flat_(n, 1.0, bristle, 0.372, SUN);
  float notch = 0.16 + 0.62 * smoothstep(0.62, 0.22, broad.r * 0.65 + hair.r * 0.35);
  float torn = torn_(facing - 0.02 - notch * smoothstep(0.75, 0.0, facing));
  float under_ = dot(n.xy, vec2(0.25, 0.97));
  float streaks = torn_(0.44 * smoothstep(0.44, 0.90, under_ + (broad.r - 0.5) * 0.5) - hair.r);
  float dragon = skin * torn * (1.0 - marks(fine.r, broad.g)) * (1.0 - streaks);

  float ink = mix(fish, dragon, spread_(grown, stroke(coat * vec2(0.09, 0.5) + 0.21).g));
  color = lay(ink, 0.0, fade);
}`

/** The head: every corner has a home on the koi and one on the dragon. */
export const HEAD_VERTEX = `
in vec3 koi;
in vec3 root;
in vec3 reach_;
in vec4 koiWay;
in vec4 way;
in float open;
uniform mat3 turn;
uniform vec3 at;
uniform float unit;
uniform vec3 jaw;
uniform vec4 grow;
uniform vec3 late;
uniform vec3 stir;
uniform vec2 bend;
uniform float swell;
out vec3 normal_;
out vec3 fish;
out vec3 made;
out float relief;
out float open_;
out float behind;
flat out float front;
flat out float part;
${CANVAS}
const float SCALE = 3.2767;
void main() {
  float code = floor(way.w * 127.0 + 0.5);
  float kind = floor(code / 24.0);
  float onJaw = (code - kind * 24.0) / 23.0;
  fish = koi * SCALE;
  vec3 start = root * SCALE, long_ = reach_ * SCALE;
  made = start + long_;
  float skull = grow.x;
  /** On the koi, seen from above, the buds lean forward and out. */
  if (kind > 0.5 && kind < 1.5) long_ *= mix(vec3(-1.0, 1.0, 1.45), vec3(1.0), skull);
  /** 1 when it looks straight at the reader. Then the mane lies closer. */
  front = smoothstep(0.58, 0.95, turn[0][2]) * skull;
  if (kind > 1.5 && kind < 2.5) long_ *= 1.0 - 0.3 * front;
  float more = kind < 0.5 ? 1.0 : (kind < 1.5 ? grow.y : grow.z);
  vec3 spot = mix(fish, start, skull) + long_ * more * (kind < 0.5 ? skull : 1.0);
  vec3 n = normalize(mix(koiWay.xyz, way.xyz, clamp(skull * 1.4 - 0.2, 0.0, 1.0)));
  /** The mane lies along the neck, and the antlers stand, however the head is held. */
  float back = kind > 1.5 && kind < 2.5 ? bend.x * smoothstep(0.0, -1.7, made.x) : 0.0;
  back += kind > 0.5 && kind < 1.5 ? bend.y * smoothstep(0.0, 0.75, distance(made.xy, vec2(0.24, 0.27))) : 0.0;
  if (back != 0.0) {
    vec2 pivot = kind < 1.5 ? vec2(0.24, 0.27) : vec2(-0.3, -0.35);
    float cb = cos(back), sb = sin(back);
    vec2 rel = spot.xy - pivot;
    spot.xy = pivot + vec2(rel.x * cb - rel.y * sb, rel.x * sb + rel.y * cb);
    n.xy = vec2(n.x * cb - n.y * sb, n.x * sb + n.y * cb);
  }
  float shut = jaw.z * onJaw * skull;
  float c = cos(shut), s = sin(shut);
  vec2 arm = spot.xy - jaw.xy;
  spot.xy = jaw.xy + vec2(arm.x * c - arm.y * s, arm.x * s + arm.y * c);
  n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
  normal_ = turn * n;
  relief = koiWay.w;
  open_ = open;
  /** How far the hair hangs on the far side of the neck, under it. */
  behind = min(-turn[2][2] * made.z, -0.15 - made.y) * 2.5;
  part = kind;
  vec3 place = at + turn * spot * unit + normal_ * swell;
  float loose = kind > 1.5 ? dot(long_, long_) * more : 0.0;
  place += late * loose * unit * 0.32;
  /** The locks ripple from root to tip, each a little later than the last. */
  float wave = sin(stir.x * 5.2 + made.x * 4.0 + made.z * 7.0) + 0.6 * sin(stir.x * 8.7 + made.y * 9.0 - made.z * 5.0);
  place += turn * vec3(0.25, 1.0, 0.5) * wave * loose * unit * 0.05 * stir.y;
  gl_Position = onCanvas(place, swell > 0.0 ? unit * 2.2 : 0.0);
}`

/** The middle of the eyes, in units of the body. */
export const EYE_AT = [1.13, -0.43, 0.42] as const

export const HEAD_FRAGMENT = `
const vec3 EYE = vec3(${EYE_AT.join(', ')});
in vec3 normal_;
in vec3 fish;
in vec3 made;
in float relief;
in float open_;
in float behind;
flat in float front;
flat in float part;
uniform float seed;
uniform float skull;
uniform float fire;
uniform float mark;
uniform float lost;
${PAINT}
void main() {
  if (lost > 0.6) discard;
  vec4 hair = stroke(vec2(made.x * 0.13 + made.y * 0.05 + seed, made.z * 0.46 + made.y * 0.52));
  if (part > 1.5 && part < 2.5 && behind > hair.r) discard;
  if (swell > 0.0) { color = lay(0.0, 0.0, 1.0); return; }
  vec3 n = normalize(normal_);
  bool isInside = n.z < -0.12 && skull > 0.5;
  float around = atan(fish.y - 0.02, abs(fish.z) + 0.12);
  vec4 wide = stroke(vec2(fish.x * 0.42 + seed, around * 0.42 + fish.x * 0.05));
  float dry = wide.r;
  float round_ = smoothstep(-0.25, 0.85, dot(n, normalize(vec3(-0.25, -0.45, 0.85))) + (dry - 0.5) * 0.35);
  float koi = mix(0.12, 1.0, smoothstep(0.30, 0.48, relief)) * mix(0.35, 1.0, round_);

  /** Light from the reader would leave a face without shade. */
  float level = part < 0.5 ? 0.475 + 0.12 * front : (part < 1.5 ? 0.38 + 0.08 * front : 0.62 + 0.08 * front);
  float dragon = isInside ? 0.0 : flat_(n, smoothstep(0.10, 0.72, open_), hair.r, level, part > 1.5 ? FRONT : normalize(mix(SUN, vec3(-0.34, -0.66, 0.60), front)));
  float rough = part < 0.5 ? 0.20 : (part < 1.5 ? 0.12 : 0.44);
  dragon *= torn_(abs(n.z) - 0.02 - rough * smoothstep(0.66, 0.30, hair.r));
  vec3 eye = vec3(made.x, made.y, abs(made.z)) - EYE;
  float out_ = dot(eye.xz, vec2(-0.6, 0.8)), high = eye.y - 0.05 * out_ - 0.02;
  float ball = length(vec2(out_ / 0.20, high / mix(0.066, 0.036, smoothstep(-0.02, 0.14, abs(out_)))));
  ball += step(0.30, abs(dot(eye.xz, vec2(0.8, 0.6)))) + step(0.5, part);
  float socket = smoothstep(1.75, 1.45, ball);
  dragon *= 1.0 - socket;
  float red = fire * smoothstep(1.06, 0.94, ball);

  float noise = stroke(vec2(fish.x * 0.5 + 0.3, around * 0.3)).g;
  float ink = mix(koi, dragon, spread_(min(1.0, skull * 2.2), noise));
  float dab = length(vec2(fish.x - 0.40, fish.z) / vec2(0.265, 0.225));
  dab += (dry - 0.5) * 0.34;
  ink *= 1.0 - step(0.02, mark) * smoothstep(mark, mark - 0.10, dab) * step(0.0, fish.y);
  color = lay(ink * (1.0 - red), red, 1.0);
}`

/** One leg mesh, moved by its bones. */
export const LEG_VERTEX = `
in vec3 spot;
in vec4 way;
in vec2 bone;
in float open;
uniform mat4 bones[11];
uniform float swell;
uniform float reach_;
out vec3 normal_;
out vec3 made;
out float open_;
out float claw;
out float thigh;
${CANVAS}
void main() {
  int a = int(bone.x + 0.5), b = int(bone.y + 0.5);
  vec3 rest = spot * 1.092267;
  float share = clamp(way.w, 0.0, 1.0);
  vec3 place = mix((bones[a] * vec4(rest, 1.0)).xyz, (bones[b] * vec4(rest, 1.0)).xyz, share);
  normal_ = normalize(mix(mat3(bones[a]) * way.xyz, mat3(bones[b]) * way.xyz, share) + 1e-6);
  made = rest;
  open_ = open;
  claw = b > 6 ? share : 0.0;
  thigh = (a == 0 ? 1.0 - share : 0.0) + (b == 0 ? share : 0.0);
  gl_Position = onCanvas(place + normal_ * swell, swell > 0.0 ? reach_ : 0.0);
}`

export const LEG_FRAGMENT = `
in vec3 normal_;
in vec3 made;
in float open_;
in float claw;
in float thigh;
uniform float seed;
uniform float lost;
${PAINT}
void main() {
  vec4 hair = stroke(vec2(made.y * 0.22 + seed, made.x * 0.31 + made.z * 0.27));
  if (lost - 0.45 > hair.g * 0.55) discard;
  /** The thigh has no end: its brush runs out over the skin of the body. */
  float root_ = made.y - made.x * 0.22 + made.z * 0.30 + (hair.r - 0.5) * 0.62;
  root_ -= 1.0 - smoothstep(0.2, 0.7, thigh);
  if (swell > 0.0) {
    if (root_ > 0.10) discard;
    color = lay(0.0, 0.0, 1.0);
    return;
  }
  if (root_ > 0.62) discard;
  vec3 n = normalize(normal_);
  vec4 fold = stroke(vec2(made.x * 0.13 + made.z * 0.17 + seed, made.y * 0.62));
  float bristle = hair.r * 0.55 + fold.r * 0.45;
  /** A leg is thin: lit from the front it never falls apart into pieces. */
  n *= n.z < 0.0 ? -1.0 : 1.0;
  float ink = flat_(n, smoothstep(0.12, 0.80, open_), bristle, mix(0.50, 0.36, claw), LEG_SUN);
  float cuff = smoothstep(0.10, 0.30, claw) * smoothstep(0.75, 0.50, claw);
  color = lay(ink * (1.0 - cuff), 0.0, 1.0);
}`

/** A fin between two rays, or one hair or whisker along one strand. */
export const RIBBON_VERTEX = `
in vec2 grid;
in vec4 strands;
in vec4 more;
uniform sampler2D ropes;
out vec2 place;
flat out vec4 kind;
flat out vec2 shape;
${CANVAS}
${ALONG}
void main() {
  float share = grid.x * more.z;
  vec3 a = along(ropes, int(strands.x), share).xyz;
  vec3 b = along(ropes, int(strands.y), share).xyz;
  vec3 spot;
  if (strands.w > 1.5) {
    spot = mix(a, b, grid.y * 0.5 + 0.5);
  } else {
    float e = 0.04;
    vec3 a0 = along(ropes, int(strands.x), max(0.0, share - e)).xyz;
    vec3 a1 = along(ropes, int(strands.x), min(1.0, share + e)).xyz;
    vec2 way = a1.xy - a0.xy;
    vec2 out_ = normalize(vec2(-way.y, way.x) + 1e-4);
    float t = grid.x;
    float full = strands.w > 0.5
      ? pow(1.0 - t, 0.72) * (0.86 + 0.22 * sin(t * 5.2 + 0.6))
      : smoothstep(0.0, 0.22, t + 0.10) * pow(1.0 - t, 0.75) * 1.25;
    spot = mix(a, b, strands.z);
    float wild = sin(t * 3.4 + more.y * 40.0) * 0.8 * t * (strands.w > 0.5 ? 0.0 : 1.0);
    spot.xy += out_ * (grid.y * full + wild) * more.x;
  }
  place = grid;
  kind = strands;
  shape = more.yw;
  if (strands.w > 0.5 && strands.w < 1.5) spot.z += more.x * 60.0;
  gl_Position = onCanvas(spot, 0.0);
}`

export const RIBBON_FRAGMENT = `
in vec2 place;
flat in vec4 kind;
flat in vec2 shape;
uniform float grown;
${PAINT}
void main() {
  float t = place.x, side = place.y, seed = shape.x;
  float ink = 1.0, cover;
  if (kind.w > 1.5) {
    float ray = shape.y + side * 0.5;
    vec4 web = stroke(vec2(t * 0.35 + seed, ray * 0.055 + seed));
    vec4 thin = stroke(vec2(t * 0.5, ray * 0.16 + seed * 0.3));
    float worn = smoothstep(-0.1, 0.22, 1.02 - t + (web.r - 0.62) * 0.9 - t * t * 0.35);
    float rib = smoothstep(0.35, 0.75, thin.r) * mix(0.9, 0.7, t);
    ink = mix(0.62, 0.20, t) + 0.62 * rib * mix(1.0, 0.8, t);
    cover = worn * mix(1.0, 0.35 + 0.65 * smoothstep(0.38, 0.62, web.r), smoothstep(0.1, 0.7, t));
    /** The soft fin of the koi dries into bare bristles on the dragon. */
    float dry = torn_(thin.r * 0.55 + web.r * 0.45 - mix(0.26, 0.66, t));
    ink = mix(ink, 1.0, grown);
    cover = mix(cover, dry, smoothstep(0.0, 0.5, grown));
  } else {
    vec4 hair = stroke(vec2(t * 0.30 + seed * 3.1, side * 0.045 + seed));
    float rim = torn_(0.82 - abs(side) - (hair.r - 0.5) * 0.35);
    float load = kind.w > 0.5 ? 1.3 : 1.12 - 0.85 * t * t;
    cover = rim * torn_(load - 0.12 - (1.0 - hair.r) * 0.9);
    if (kind.w < 0.5) ink = torn_(hair.r + 0.25 * t + 0.35 * (1.0 - abs(side)) - 0.39);
  }
  if (cover < 0.04) discard;
  color = lay(ink, 0.0, cover);
}`

/** Flames of the brush that leave the skin of the body: ridge and belly. */
export const FUR_VERTEX = `
in vec2 grid;
in vec4 root;
in vec4 more;
uniform sampler2D bones;
uniform int row;
uniform float amount;
uniform float clock;
uniform vec2 breeze;
out vec2 place;
flat out float seed_;
${CANVAS}
${ALONG}
void main() {
  float e = 0.35 / float(textureSize(bones, 0).x);
  vec4 here = along(bones, row, root.x);
  vec4 near = along(bones, row, max(0.0, root.x - e));
  vec4 far = along(bones, row, min(1.0, root.x + e));
  vec4 girth = along(bones, row + 1, root.x);
  vec3 ahead, up, side;
  axes(near, far, here.w, ahead, up, side);
  float c = cos(root.y), s = sin(root.y);
  vec3 out3 = normalize(side * c + up * s);
  vec3 right = normalize(vec3(-ahead.y, ahead.x, 0.0));
  float more_ = 1.0;
  if (more.z > 0.5) {
    /** Along the two edges we see, whatever way the body is turned. */
    out3 = normalize(right * sign(root.y) + vec3(0.0, 0.0, 0.22));
    more_ = mix(0.72, 1.3, smoothstep(-0.5, 0.6, dot(right * sign(root.y), up)));
  }
  vec3 skin = here.xyz + out3 * girth.x * 0.84;
  float t = grid.x;
  float long_ = root.z * girth.x * amount * more_;
  /** Hair lies back. Wind from behind gets under it and lifts it. */
  float blows = min(1.4, length(breeze));
  float under = max(0.0, dot(ahead.xy, breeze));
  float loose = 0.5 + 0.5 * sin(more.y * 57.0);
  /** A gust runs down the body, and between two of them the hair lies still. */
  float front = sin(clock * 1.9 - root.x * 15.0 + 1.2 * sin(clock * 0.53));
  float puff = smoothstep(-0.15, 0.95, front) * min(1.0, blows * 1.6);
  float lay = more.x * (1.0 - min(0.7, under * (0.35 + 0.7 * loose) * (1.0 - 0.7 * more.w) + 0.4 * puff * (0.35 + 0.65 * loose)) - 0.12 * blows * loose);
  long_ *= 1.0 + 0.4 * puff * loose;
  vec3 way = normalize(out3 * (1.0 - lay) - ahead * lay);
  vec3 spot = skin + (way * t - ahead * t * t * 0.62) * long_;
  spot += right * girth.z * t * t * long_ * 0.7;
  /** Wind that runs from the head to the tail; every tuft answers late. */
  float gust = 0.62 * sin(clock * 2.1 - root.x * 17.0 + more.y * 1.5)
    + 0.38 * sin(clock * 3.7 - root.x * 41.0 + more.y * 6.0);
  gust *= 1.0 + 0.9 * blows * loose;
  float flutter = sin(clock * 11.0 - root.x * 90.0 + more.y * 6.28) * puff * (0.4 + 0.6 * loose);
  spot += right * flutter * 0.2 * t * t * long_;
  /** Soft hair bends along its whole length, root first and tip last. */
  float soft = more.w;
  float bend = sin(clock * 3.4 - t * 3.0 - root.x * 34.0 + more.y * 2.2) + 0.5 * sin(clock * 6.1 - t * 5.0 - root.x * 71.0 + more.y * 6.28);
  spot += right * bend * soft * (0.1 + 0.26 * puff) * t * (0.5 + t) * long_;
  spot -= ahead * soft * 0.35 * t * t * long_;
  spot += (right * 0.34 * gust - ahead * 0.10 * gust) * t * t * long_;
  spot.xy += breeze * (0.2 + 0.5 * loose) * (0.45 + 1.15 * puff) * (1.0 + 0.5 * soft) * t * t * long_;
  vec2 flow = normalize((way - ahead * 1.24 * t + right * 0.6 * gust * t).xy + 1e-4);
  float full = pow(1.0 - t, 0.85) * (0.72 + 0.9 * t);
  spot.xy += vec2(-flow.y, flow.x) * grid.y * full * root.w * girth.x;
  place = grid;
  seed_ = more.y;
  spot.z += girth.x * 0.05;
  gl_Position = girth.w > 0.55 || long_ < 0.4 ? vec4(2.0, 2.0, 2.0, 1.0) : onCanvas(spot, 0.0);
}`

export const FUR_FRAGMENT = `
in vec2 place;
flat in float seed_;
${PAINT}
void main() {
  float t = place.x, side = place.y;
  vec4 hair = stroke(vec2(t * 0.24 + seed_ * 3.1, side * 0.06 + seed_));
  float rim = torn_(0.86 - abs(side) - (hair.r - 0.5) * 0.5);
  float split = torn_(hair.r + 0.35 * (1.0 - t) - 0.26);
  float cover = rim * split;
  if (cover < 0.04) discard;
  float gap = torn_(0.70 - side - (hair.r - 0.5) * 0.5);
  color = lay(gap, 0.0, cover);
}`

/** What they eat: a grain, or the burning pearl that dragons hunt. */
export const FOOD_VERTEX = `
in vec2 corner;
in vec3 morsel;
in vec2 kind;
out vec2 place;
flat out vec2 kind_;
${CANVAS}
void main() {
  place = corner * (kind.x > 0.5 ? 4.0 : 1.5);
  kind_ = kind;
  gl_Position = morsel.z < 0.3 ? vec4(2.0, 2.0, 2.0, 1.0) : onCanvas(vec3(morsel.xy + place * morsel.z, 700.0), 0.0);
}`

export const FOOD_FRAGMENT = `
in vec2 place;
flat in vec2 kind_;
uniform float clock;
${PAINT}
/** One tongue of fire: it stands on the pearl and licks to a thin tip. */
float tongue(vec2 p, float at, float high, float wide, float late) {
  float up = (0.7 - p.y) / high;
  float sway = sin(up * 4.2 - clock * 6.5 + late) * 0.34 * up + 0.30 * up * up;
  float body = wide * (1.0 - up) * (0.55 + 1.1 * sqrt(max(up, 0.0)));
  return up < 0.0 || up > 1.0 ? -1.0 : body - abs(p.x - at - sway);
}
void main() {
  float round_ = length(place);
  if (kind_.x < 0.5) {
    float grain = torn_(1.0 - round_);
    float rim = torn_(1.42 - round_);
    float shade = torn_(length(place - vec2(0.42, 0.46)) - 0.42);
    if (rim < 0.02) discard;
    color = lay(grain * shade, 0.0, rim);
    return;
  }
  vec4 hair = stroke(place * vec2(0.11, 0.05) + vec2(kind_.y, clock * 0.22 + kind_.y * 3.0));
  float rough = (hair.r - 0.5) * 0.34;
  float beat = 1.0 + 0.12 * sin(clock * 9.0 + kind_.y * 40.0);
  float fire = max(tongue(place, 0.0, 3.6 * beat, 0.95, 0.0),
    max(tongue(place, -0.85, 2.3 / beat, 0.6, 2.1), tongue(place, 0.8, 2.7 * beat, 0.6, 4.0)));
  float flame = torn_(fire + rough);
  float dark = torn_(fire + rough + 0.16);
  float ball = torn_(1.0 - round_);
  float rim = torn_(1.2 - round_);
  /** Shade along its lower edge, in strokes. */
  float low = length(place + vec2(0.30, 0.36));
  float ink = ball * (1.0 - torn_(low - 1.0 + (hair.g - 0.5) * 0.7));
  float red = flame * (1.0 - rim);
  float cover = max(rim, dark);
  if (cover < 0.02) discard;
  color = lay(ink, red, cover);
}`
