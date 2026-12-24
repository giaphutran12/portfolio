import { ALONG, CANVAS, PAINT } from './shader-parts'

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
