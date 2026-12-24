import { ALONG, CANVAS, PAINT, SKIN, WIND } from './shader-parts'

/** The swept body. Two rows a body: x y z roll, then width depth lean lost. */
export const BODY_VERTEX = `
in vec2 grid;
uniform float long_;
uniform float swell;
out vec3 normal_;
out vec2 coat;
out float lost;
${CANVAS}
${ALONG}
${SKIN}
void main() {
  float share = grid.x;
  Skin skin = skinAt(share);
  float turn = grid.y * 6.2831853;
  float c = cos(turn), s = sin(turn);
  vec2 half_ = max(skin.girth.xy, 0.15) + swell;
  vec3 spot = skin.here.xyz + skin.side * c * half_.x + skin.up * s * half_.y;
  normal_ = normalize(skin.side * c * half_.y + skin.up * s * half_.x - skin.ahead * skin.taper * half_.x);
  coat = vec2(share * long_, grid.y);
  lost = skin.girth.w;
  gl_Position = onCanvas(spot, swell * 4.0);
}`

export const BODY_FRAGMENT = `
in vec3 normal_;
in vec2 coat;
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
  float round_ = rounded(n, dry);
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
uniform vec3 grow;
uniform vec3 late;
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
${WIND}
const float SCALE = 3.2767;
vec2 turned(vec2 v, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}
void main() {
  float code = floor(way.w * 127.0 + 0.5);
  float kind = floor(code / 24.0);
  float onJaw = (code - kind * 24.0) / 23.0;
  bool isAntler = kind > 0.5 && kind < 1.5, isMane = kind > 1.5 && kind < 2.5;
  fish = koi * SCALE;
  vec3 start = root * SCALE, long_ = reach_ * SCALE;
  made = start + long_;
  float skull = grow.x;
  /** On the koi, seen from above, the buds lean forward and out. */
  if (isAntler) long_ *= mix(vec3(-1.0, 1.0, 1.45), vec3(1.0), skull);
  /** 1 when it looks straight at the reader. Then the mane lies closer. */
  front = smoothstep(0.58, 0.95, turn[0][2]) * skull;
  if (isMane) long_ *= 1.0 - 0.3 * front;
  float more = kind < 0.5 ? 1.0 : (isAntler ? grow.y : grow.z);
  vec3 spot = mix(fish, start, skull) + long_ * more * (kind < 0.5 ? skull : 1.0);
  vec3 n = normalize(mix(koiWay.xyz, way.xyz, clamp(skull * 1.4 - 0.2, 0.0, 1.0)));
  /** The mane lies along the neck, and the antlers stand, however the head is held. */
  float back = isMane ? bend.x * smoothstep(0.0, -1.7, made.x) : 0.0;
  back += isAntler ? bend.y * smoothstep(0.0, 0.75, distance(made.xy, vec2(0.24, 0.27))) : 0.0;
  if (back != 0.0) {
    vec2 pivot = kind < 1.5 ? vec2(0.24, 0.27) : vec2(-0.3, -0.35);
    spot.xy = pivot + turned(spot.xy - pivot, back);
    n.xy = turned(n.xy, back);
  }
  float shut = jaw.z * onJaw * skull;
  spot.xy = jaw.xy + turned(spot.xy - jaw.xy, shut);
  n.xy = turned(n.xy, shut);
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
  float wave = sin(clock * 5.2 + made.x * 4.0 + made.z * 7.0) + 0.6 * sin(clock * 8.7 + made.y * 9.0 - made.z * 5.0);
  place += turn * vec3(0.25, 1.0, 0.5) * wave * loose * unit * 0.05 * blowing();
  gl_Position = onCanvas(place, swell > 0.0 ? unit * 2.2 : 0.0);
}`

export const HEAD_FRAGMENT = `
/** The middle of the eyes, in units of the body. */
const vec3 EYE = vec3(1.13, -0.43, 0.42);
in vec3 normal_;
in vec3 fish;
in vec3 made;
in float relief;
in float open_;
in float behind;
flat in float front;
flat in float part;
uniform float seed;
uniform vec3 grow;
uniform float fire;
uniform float mark;
uniform float lost;
${PAINT}
void main() {
  if (lost > 0.6) discard;
  float skull = grow.x;
  vec4 hair = stroke(vec2(made.x * 0.13 + made.y * 0.05 + seed, made.z * 0.46 + made.y * 0.52));
  if (part > 1.5 && part < 2.5 && behind > hair.r) discard;
  if (swell > 0.0) { color = lay(0.0, 0.0, 1.0); return; }
  vec3 n = normalize(normal_);
  /** From below we look past the neck into the hollow skull: its far wall is skin too. */
  bool isInside = n.z < -0.12 && skull > 0.5;
  if (isInside) n = -n;
  float around = atan(fish.y - 0.02, abs(fish.z) + 0.12);
  vec4 wide = stroke(vec2(fish.x * 0.42 + seed, around * 0.42 + fish.x * 0.05));
  float dry = wide.r;
  float round_ = rounded(n, dry);
  float koi = mix(0.12, 1.0, smoothstep(0.30, 0.48, relief)) * mix(0.35, 1.0, round_);

  /** Light from the reader would leave a face without shade. */
  float level = part < 0.5 ? 0.475 + 0.12 * front : (part < 1.5 ? 0.38 + 0.08 * front : 0.62 + 0.08 * front);
  float dragon = flat_(n, isInside ? 1.0 : smoothstep(0.10, 0.72, open_), hair.r, level, part > 1.5 ? FRONT : normalize(mix(SUN, vec3(-0.34, -0.66, 0.60), front)));
  float rough = part < 0.5 ? 0.20 : (part < 1.5 ? 0.12 : 0.44);
  dragon *= torn_(abs(n.z) - 0.02 - rough * smoothstep(0.66, 0.30, hair.r));
  vec3 eye = vec3(made.x, made.y, abs(made.z)) - EYE;
  float out_ = dot(eye.xz, vec2(-0.6, 0.8)), high = eye.y - 0.05 * out_ - 0.02;
  float ball = length(vec2(out_ / 0.20, high / mix(0.066, 0.036, smoothstep(-0.02, 0.14, abs(out_)))));
  ball += step(0.30, abs(dot(eye.xz, vec2(0.8, 0.6)))) + step(0.5, part);
  if (isInside) ball = 2.0;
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
