/** So long the veil closes, and so long it takes to open again, in seconds. */
export const CLOSES = 2.2
export const OPENS = 3

/** A gust comes out of the spot, and then blows across. Dust and petals fly in it. */
const GUST = `
float burst;
float much;

void blow(float speed) {
  burst = rush(p - a, now * speed);
  vec2 wind = vec2(p.x * 1.25 - now * 1.35, p.y * 2.1 + now * 0.22);
  float across = cloud(wind + vec2(cloud(wind * 0.8 + 4.0), cloud(wind * 0.9)) * 1.1);
  much = mix(burst, across, turn);
}

float gustCover(float rest) {
  float closing = smoothstep(0.0, 0.34, closed * reach - r + (burst - 0.5) * 0.7 - 0.02);
  return coverOf(closing * smoothstep(0.0, 0.06, closed), clearing(rest, 0.3));
}

float glow() {
  return exp(-r * mix(4.5, 1.5, closed)) * (1.0 - turn * 0.85);
}
`

/** Into the flame. A gust throws up dust, and it settles on the next scene. */
const FLAME = `${GUST}
/** Bright grains in loose cells, drawn long the way they fly. */
float grains(vec2 p, float density) {
  vec2 cell = floor(p);
  vec2 spot = fract(p) - 0.5;
  float dice = hash(cell + 3.7);
  vec2 off = (vec2(hash(cell), hash(cell + 9.1)) - 0.5) * 0.6;
  float near = 1.0 - smoothstep(0.0, 0.16, length(spot - off));
  return near * step(1.0 - density, dice);
}

vec3 flyingDust() {
  vec2 flight = vec2(p.x * 9.0 - now * 17.0, p.y * 60.0 + sin(p.x * 3.0 + now * 2.0) * 1.6);
  float dust = grains(flight, 0.3) + grains(flight * 0.62 + 5.0, 0.22);
  return vec3(0.5, 0.43, 0.32) * dust * turn * smoothstep(0.3, 0.75, much) * 1.2;
}

vec3 sparks() {
  vec2 away = p - a;
  vec2 polar = vec2(atan(away.y, away.x) * 9.0, log(length(away) + 0.02) * 3.2 - now * 4.2);
  float fire = grains(polar * 1.6, 0.2) * 0.8 + grains(polar * 2.7 + 3.0, 0.2) * 0.6;
  return EMBER * fire * 1.1 * smoothstep(0.1, 0.4, closed) * (1.0 - turn);
}

void drawVeil() {
  blow(0.62);
  cover = gustCover(much * 0.45 + share.y * 0.55);
  paint = mix(vec3(0.035, 0.028, 0.02), vec3(0.52, 0.44, 0.33), smoothstep(0.18, 0.85, much));
  paint += EMBER * glow() * (0.35 + much) * 0.85;
  paint += flyingDust();
  paint *= grain;
  shine = sparks();
}`

/** Into the one lit window. Its light comes out, and petals with it. */
const WINDOW = `${GUST}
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

void drawPetals() {
  float thick = smoothstep(0.25, 0.8, closed) * (1.0 - smoothstep(0.45, 1.0, opened));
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

void drawVeil() {
  blow(0.4);
  cover = gustCover(1.0 - clamp(length(p - b) / 1.6, 0.0, 1.0) * 0.55 - much * 0.45);
  paint = mix(vec3(0.05, 0.035, 0.02), vec3(0.34, 0.24, 0.13), much);
  paint += GOLD * glow() * 0.75;
  paint *= grain;
  drawPetals();
}`

/** A black cloak sweeps past. */
const CLOAK = `
float foldsAt(float along) {
  float fan = along + p.y * 0.12 + 0.09 * sin(p.y * 1.9 + now * 1.3);
  float wave = fan * 6.0 + sin(p.y * 1.7 + now * 1.6) * 0.5;
  float fold = 0.5 + 0.5 * sin(wave + 0.8 * sin(wave * 0.43 + 1.0));
  float deep = 0.5 + 0.5 * sin(wave * 2.3 + 0.7);
  return pow(fold, 5.0) * (0.7 + 0.3 * deep) + pow(deep, 14.0) * fold * 0.4;
}

void drawVeil() {
  float hem = sin(p.y * 2.6 + now * 2.1) * 0.1 + sin(p.y * 6.1 - now * 3.0) * 0.03
            + (share.y - 0.5) * -0.5;
  float in_ = smoothstep(0.0, 1.0, closed);
  float out_ = smoothstep(0.0, 1.0, opened);
  float lead = mix(whole.x + 0.7, -0.9, in_) + hem;
  float trail = mix(whole.x + 0.9, -0.9, out_) + hem;
  float edge = coverOf(p.x - lead, trail - p.x);
  cover = closed + opened < 0.02 ? 0.0 : smoothstep(0.0, 0.012, edge);
  float light = foldsAt(p.x + (in_ + out_) * (whole.x + 1.7) - hem);
  paint = vec3(0.016, 0.013, 0.01) + vec3(0.17, 0.135, 0.09) * light;
  paint += GOLD * 0.3 * exp(-abs(edge) * 60.0);
  paint *= grain * (0.75 + 0.25 * (1.0 - share.y));
}`

/** The light on the cross grows until it is a morning sky. */
const MORNING = `
void drawVeil() {
  vec2 toward = (p - a) / max(r, 0.001);
  float rays = cloud(toward * 2.6 + vec2(now * 0.12, now * 0.2)) * 0.75
             + noise(toward * 8.0 - now * 0.15) * 0.25;
  float haze = cloud(vec2(p.x * 0.9 - now * 0.25, p.y * 1.9 + now * 0.05));
  float closing = smoothstep(0.0, 0.75, closed * (reach + 0.5) - r + (rays - 0.5) * 1.3 - 0.1);
  float rest = haze * 0.6 + (1.0 - share.y) * 0.4;
  cover = coverOf(closing * smoothstep(0.0, 0.1, closed), clearing(rest, 0.5));
  paint = mix(vec3(0.2, 0.15, 0.09), vec3(0.6, 0.5, 0.35), mix(rays, haze, turn));
  paint += vec3(0.4, 0.33, 0.22) * exp(-r * 2.0) * (1.0 - turn);
  paint *= grain;
  float star = exp(-r * 7.0) * 0.8 * smoothstep(0.0, 0.25, closed) * (1.0 - turn);
  shine = vec3(0.7, 0.6, 0.42) * star;
}`

/** The glint on the mask stays alone in the dark, and becomes the lamp. */
const GLINT = `
float darkness() {
  float closing = smoothstep(-0.25, 0.25, r - mix(reach, -0.3, closed) + (cloud(p * 2.0 + now * 0.3) - 0.5) * 0.3);
  float lit = length((p - b) * vec2(1.0, 1.12));
  float flicker = 1.0 + 0.035 * sin(now * 13.0) + 0.025 * sin(now * 21.0 + 1.0);
  float radius = mix(-0.45, length(max(b, whole - b)) + 0.5, opened * opened) * flicker;
  return coverOf(closing, smoothstep(-0.02, 0.45, lit - radius));
}

vec3 travellingSpark() {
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
  return tone * (core * 1.4 + arms * 0.8 * (1.0 - move) + halo) * spark * ends;
}

void drawVeil() {
  cover = darkness();
  paint = vec3(0.012, 0.01, 0.007);
  shine = travellingSpark();
}`

/** How one scene gives way to the next, by the scene it starts from. */
export const WAYS = {
  chess: FLAME,
  parley: WINDOW,
  around: CLOAK,
  upright: MORNING,
  baldwin: GLINT,
} as const

export type Way = keyof typeof WAYS
