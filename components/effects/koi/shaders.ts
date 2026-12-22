export const FULL_SCREEN = `
out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const NOISE = `
float wild(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wild(i), wild(i + vec2(1.0, 0.0)), f.x),
    mix(wild(i + vec2(0.0, 1.0)), wild(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloud(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15;
}`

export const SWIMMER_VERTEX = `
layout(location = 0) in vec4 place;
layout(location = 1) in vec4 paint;
layout(location = 2) in vec4 about;
uniform vec2 size;
uniform float offset;
out vec2 spot;
flat out vec4 brush;
flat out vec4 body;
void main() {
  spot = place.zw;
  brush = paint;
  body = about;
  gl_Position = vec4((place.xy + vec2(0.0, offset)) / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`

/** Writes light, warm and glow, not colours. The page tints them later. */
export const SWIMMER_FRAGMENT = `
precision highp float;
precision highp sampler2D;
in vec2 spot;
flat in vec4 brush;
flat in vec4 body;
uniform sampler2D head;
out vec4 color;
${NOISE}

vec2 scales(vec2 p) {
  float row = floor(p.x);
  vec2 cell = vec2(p.x - row, fract(p.y + 0.5 * mod(row, 2.0)) - 0.5);
  float far = length(cell * vec2(0.92, 1.25));
  float inside = 1.0 - smoothstep(0.70, 0.78, far);
  float rim = smoothstep(0.52, 0.72, far) * inside;
  return vec2(mix(0.0, smoothstep(0.0, 0.72, far), inside), rim);
}

vec4 paintBody() {
  float along = spot.x;
  float across = spot.y;
  float seed = body.x;
  float girth = body.z;
  float dragon = clamp(body.w, 0.0, 1.0);
  float distance = along * body.y;
  float turn = 0.44 * dragon * sin(distance / (girth * 8.0) + seed);
  float side = clamp(across + turn, -1.0, 1.0);
  float around = asin(clamp(across, -1.0, 1.0)) / 1.5708;
  float dome = sqrt(max(0.0, 1.0 - across * across));

  vec2 grid = vec2(distance / (girth * mix(0.23, 0.34, dragon)), (around + turn) * mix(5.6, 3.6, dragon));
  vec2 scale = scales(grid);
  float wash = cloud(vec2(distance / girth * 0.9 + seed * 9.0, across * 1.4));
  float grain = noise(vec2(distance / girth * 13.0, across * 11.0 + seed));

  float light = brush.y + 0.10 * (wash - 0.5);
  float warm = brush.z;
  vec2 back = vec2(distance / girth * 0.60 + seed * 3.7, across * 0.55 + seed);
  back += 0.55 * vec2(noise(back * 1.7 + 3.1), noise(back * 1.7 + 9.7)) - 0.27;
  float patch_ = noise(back) * 0.62 + noise(back * 1.9 + 4.4) * 0.30 + grain * 0.08;
  float blot = smoothstep(0.50, 0.535, patch_ + 0.05 * dome) * brush.w * (1.0 - dragon);
  float pool = blot * (1.0 - smoothstep(0.52, 0.60, patch_ + 0.05 * dome));
  light = mix(light, 0.62 - 0.14 * pool, blot);
  warm = mix(warm, 1.0, blot);

  float gold = 0.66 + 0.20 * (wash - 0.5);
  light = mix(light, gold, dragon);
  warm = mix(warm, 0.30 + 0.62 * smoothstep(0.46, 0.70, wash), dragon);

  float show = mix(0.42, 1.0, dragon) * smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.86, along);
  light += (scale.x - 0.5) * 0.24 * show;
  light -= scale.y * 0.34 * show * (1.0 - 0.4 * blot);

  float belly = smoothstep(0.60, 0.66, side) * dragon * smoothstep(0.03, 0.12, along);
  float band = fract(distance / (girth * 0.46));
  float plate = 0.93 - 0.45 * smoothstep(0.78, 0.98, band) - 0.18 * (1.0 - band);
  light = mix(light, plate, belly);
  warm = mix(warm, 0.22, belly);
  light -= 0.45 * dragon * exp(-pow((side - 0.62) * 22.0, 2.0));

  light *= mix(0.40, 1.04, pow(dome, 0.8));
  light += 0.14 * exp(-pow((across + 0.32) * 4.0, 2.0)) * (1.0 - belly);
  light -= 0.14 * exp(-pow(side * 9.0, 2.0)) * mix(0.8, 1.0, dragon);
  light -= 0.06 * (grain - 0.5);

  float edge = fwidth(across) * 1.2;
  float alpha = 1.0 - smoothstep(1.0 - edge * 2.0, 1.0, abs(across));
  alpha *= smoothstep(0.0, 0.03, along) * (1.0 - smoothstep(0.985, 1.0, along) * (1.0 - dragon));
  return vec4(clamp(light, 0.03, 1.0), clamp(warm, 0.0, 1.0), 0.0, alpha);
}

vec4 paintFin() {
  float out_ = spot.x;
  float ray = spot.y;
  float seed = body.x;
  float line = 0.5 + 0.5 * sin(ray * 46.0 + noise(vec2(ray * 6.0 + seed, out_ * 2.0)) * 3.0);
  float fine = noise(vec2(ray * 60.0 + seed * 5.0, out_ * 3.0));
  float torn = 0.80 + 0.17 * noise(vec2(ray * 9.0 + seed * 3.0, 1.0));
  float alpha = brush.w * (1.0 - smoothstep(torn - 0.16, torn, out_));
  alpha *= mix(1.0, 0.5, smoothstep(0.0, 1.0, out_)) * mix(0.6, 1.0, line) * mix(0.8, 1.0, fine);
  alpha *= 1.0 - smoothstep(0.90, 1.0, abs(ray));
  float light = brush.y * mix(0.82, 1.0, line) - 0.20 * (1.0 - smoothstep(0.0, 0.25, out_));
  float warm = brush.z + 0.25 * (1.0 - smoothstep(0.0, 0.4, out_));
  return vec4(light, warm, 0.0, alpha);
}

vec4 paintStroke() {
  float along = spot.x;
  float across = spot.y;
  float seed = body.x;
  float edge = max(fwidth(across), 0.02);
  float hair = noise(vec2(across * 5.0 + seed * 11.0, along * 2.2 + seed));
  float dry = noise(vec2(across * 9.0 + seed * 3.0, along * 1.4));
  float alpha = brush.w * (1.0 - smoothstep(1.0 - edge * 1.6, 1.0, abs(across)));
  float light = brush.y + 0.26 * (hair - 0.5) - 0.16 * across;
  float isLimb = step(1.5, body.w);
  vec2 scale = scales(vec2(along * body.y / (body.z * 0.62), across * 1.7));
  light += isLimb * ((scale.x - 0.5) * 0.24 - scale.y * 0.32);
  light *= mix(1.0, mix(0.5, 1.08, sqrt(max(0.0, 1.0 - across * across))), max(isLimb, 0.45));
  alpha *= mix(1.0, 1.0 - 0.55 * smoothstep(0.55, 1.0, along) * dry, 1.0 - isLimb);
  return vec4(clamp(light, 0.03, 1.0), brush.z, 0.0, alpha);
}

vec4 paintHead() {
  vec4 found = texture(head, spot * 0.5 + 0.5);
  if (found.a < 0.004) return vec4(0.0);
  return vec4(found.rgb / found.a, found.a);
}

void main() {
  vec4 found = brush.x < 0.5 ? paintBody()
    : brush.x < 1.5 ? paintFin()
    : brush.x < 2.5 ? paintStroke()
    : paintHead();
  color = vec4(found.rgb * found.a, found.a);
}`

const TINT = `
vec3 tint(float light, float warm, float glow, float paper) {
  vec3 night = light < 0.5
    ? mix(vec3(0.050, 0.038, 0.028), vec3(0.50, 0.385, 0.25), light * 2.0)
    : mix(vec3(0.50, 0.385, 0.25), vec3(0.95, 0.895, 0.79), light * 2.0 - 1.0);
  vec3 ember = light < 0.6
    ? mix(vec3(0.11, 0.035, 0.018), vec3(0.72, 0.325, 0.145), light / 0.6)
    : mix(vec3(0.72, 0.325, 0.145), vec3(0.95, 0.72, 0.45), (light - 0.6) / 0.4);
  vec3 day = light < 0.5
    ? mix(vec3(0.045, 0.037, 0.030), vec3(0.46, 0.37, 0.265), light * 2.0)
    : mix(vec3(0.46, 0.37, 0.265), vec3(0.985, 0.96, 0.905), light * 2.0 - 1.0);
  vec3 found = mix(mix(night, day, paper), ember, smoothstep(0.1, 1.0, warm) * 0.92);
  return mix(found, vec3(1.0, 0.83, 0.48), glow * 0.7);
}`

/** Things that float on the water hide what swims below them. */
const FLOATS = `
uniform vec4 floats[8];
uniform float corners[8];
float open(vec2 place) {
  float free = 1.0;
  for (int i = 0; i < 8; i++) {
    vec4 box = floats[i];
    if (box.z <= 0.0) continue;
    vec2 away = abs(place - box.xy) - box.zw + corners[i];
    float far = length(max(away, 0.0)) + min(max(away.x, away.y), 0.0) - corners[i];
    free *= smoothstep(-0.5, 0.5, far);
  }
  return free;
}`

const BANDS = `
uniform vec2 bands[4];
float paperAt(float y) {
  for (int i = 0; i < 4; i++) if (y >= bands[i].x && y < bands[i].y) return 1.0;
  return 0.0;
}`

/** One soft bump of water, as wide as the body that pushes it up. */
export const BUMP_VERTEX = `
layout(location = 0) in vec4 bump;
uniform vec2 size;
out vec2 spot;
flat out float height;
void main() {
  spot = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  height = bump.w;
  vec2 place = (bump.xy + spot * bump.z) / size;
  gl_Position = vec4(place * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`

export const BUMP_FRAGMENT = `
precision highp float;
in vec2 spot;
flat in float height;
out vec4 color;
void main() {
  float far = dot(spot, spot);
  if (far > 1.0) discard;
  float soft = 1.0 - far;
  color = vec4(height * soft * soft, 0.0, 0.0, 1.0);
}`

/** The wave equation. x is height, y is speed. */
export const WAVE_FRAGMENT = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform sampler2D waves;
uniform sampler2D bumps;
uniform sampler2D before;
uniform vec2 texel;
uniform float shift;
uniform float push;
uniform vec3 splash;
uniform vec2 size;
out vec4 color;
void main() {
  vec2 from = uv - vec2(0.0, shift);
  if (from.y < 0.0 || from.y > 1.0) { color = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 here = texture(waves, from).xy;
  float around = 0.25 * (texture(waves, from + vec2(texel.x, 0.0)).x
    + texture(waves, from - vec2(texel.x, 0.0)).x
    + texture(waves, from + vec2(0.0, texel.y)).x
    + texture(waves, from - vec2(0.0, texel.y)).x);
  float speed = (here.y + (around - here.x) * 0.9) * 0.989;
  float height = mix(here.x + speed, around, 0.03) * 0.9975;
  height += (texture(bumps, uv).x - texture(before, from).x) * push;
  vec2 away = (vec2(uv.x, 1.0 - uv.y) - splash.xy) * size;
  height -= splash.z * exp(-dot(away, away) / 900.0);
  vec2 edge = smoothstep(vec2(0.0), vec2(0.03), uv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - uv);
  color = vec4(clamp(height, -2.0, 2.0) * edge.x * edge.y, clamp(speed, -1.0, 1.0), 0.0, 1.0);
}`

/** Colours the swimmers for the ground they pass over, and lights the water. */
export const POND_FRAGMENT = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform sampler2D swimmers;
uniform sampler2D waves;
uniform vec2 size;
uniform vec2 texel;
uniform float clock;
out vec4 color;
${NOISE}
${TINT}
${FLOATS}
${BANDS}

void main() {
  vec2 place = vec2(uv.x, 1.0 - uv.y) * size;
  float free = open(place);
  if (free <= 0.0) { color = vec4(0.0); return; }
  float paper = paperAt(place.y);

  float here = texture(waves, uv).x;
  float l = texture(waves, uv - vec2(texel.x, 0.0)).x;
  float r = texture(waves, uv + vec2(texel.x, 0.0)).x;
  float t = texture(waves, uv + vec2(0.0, texel.y)).x;
  float b = texture(waves, uv - vec2(0.0, texel.y)).x;
  vec2 slope = vec2(r - l, t - b);

  vec2 look = uv + slope * 22.0 / size;
  vec4 found = texture(swimmers, look);
  float soft = textureLod(swimmers, look, 3.0).a;
  float alpha = found.a;
  vec3 paint = alpha > 0.003 ? found.rgb / alpha : vec3(0.0);
  float rim = smoothstep(0.35, 1.0, alpha) * (1.0 - smoothstep(0.55, 0.95, soft));
  float light = paint.x + rim * mix(0.10, -0.26, paper);
  vec3 tone = tint(clamp(light, 0.0, 1.0), paint.y, paint.z, paper);

  vec2 fall = mix(vec2(10.0, -16.0), vec2(14.0, -24.0), paper) / size;
  float shade = textureLod(swimmers, look - fall, 4.0).a * mix(0.62, 0.24, paper);
  vec3 dusk = mix(vec3(0.012, 0.010, 0.008), vec3(0.23, 0.16, 0.09), paper);
  vec4 result = vec4(tone * alpha, alpha) + vec4(dusk * shade, shade) * (1.0 - alpha);

  float facing = dot(slope, vec2(-0.6, 0.8));
  float steep = length(slope);
  float focus = l + r + t + b - 4.0 * here;
  float ripple = smoothstep(0.004, 0.05, steep);
  vec2 drift = place / 74.0 + slope * 9.0;
  float net = noise(drift + vec2(clock * 0.21, 0.0)) - noise(drift * 1.13 - vec2(0.0, clock * 0.17) + 5.0);
  float threads = pow(1.0 - min(1.0, abs(net) * 3.4), 6.0);
  float around = max(ripple, 0.8 * smoothstep(0.0, 0.7, textureLod(swimmers, uv, 5.0).a));
  float glint = smoothstep(0.012, 0.16, abs(facing)) * 0.40 + clamp(focus * 3.2, 0.0, 0.34);
  glint += threads * around * mix(0.17, 0.20, paper);
  glint = min(glint, 0.6);
  vec3 gleam = mix(
    facing > -0.01 ? vec3(0.96, 0.84, 0.64) : vec3(0.42, 0.33, 0.21),
    facing > -0.01 ? vec3(1.0, 0.99, 0.96) : vec3(0.50, 0.38, 0.23), paper);
  result = vec4(gleam * glint, glint) + result * (1.0 - glint);
  color = result * free;
}`

export const WORDS_VERTEX = `
uniform vec2 size;
uniform vec4 box;
out vec2 place;
out vec2 local;
void main() {
  local = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  place = box.xy + local * box.zw;
  gl_Position = vec4(place / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`

/** The words, seen through the water. They lie above the fish. */
export const WORDS_FRAGMENT = `
precision highp float;
precision highp sampler2D;
in vec2 place;
in vec2 local;
uniform sampler2D words;
uniform sampler2D waves;
uniform sampler2D bumps;
uniform sampler2D swimmers;
uniform vec2 size;
uniform vec2 texel;
uniform vec4 box;
uniform float bend;
uniform float blur;
uniform float veil;
out vec4 color;
${FLOATS}
${BANDS}

vec2 slopeOf(sampler2D water, vec2 uv, vec2 reach) {
  return vec2(
    texture(water, uv + vec2(reach.x, 0.0)).x - texture(water, uv - vec2(reach.x, 0.0)).x,
    texture(water, uv + vec2(0.0, reach.y)).x - texture(water, uv - vec2(0.0, reach.y)).x);
}

void main() {
  float free = open(place);
  if (free <= 0.0) { color = vec4(0.0); return; }
  vec2 uv = vec2(place.x, size.y - place.y) / size;
  vec2 lens = slopeOf(bumps, uv, texel * 3.0);
  vec2 wave = 0.5 * slopeOf(waves, uv, texel * 2.0) + 0.25 * slopeOf(waves, uv, texel * 4.0);
  vec2 push = (lens * 74.0 + wave * 105.0) * bend * vec2(1.0, -1.0);
  vec2 from = local + push / box.zw;
  vec4 ink = texture(words, from);
  float near = textureLod(words, from, blur + 1.6 * veil).a;
  float under = textureLod(swimmers, uv, 1.0).a;
  float paper = paperAt(place.y);
  float halo = smoothstep(0.0, mix(0.42, 0.10, veil), near) * under;
  halo *= mix(mix(0.74, 0.66, paper), 0.90, veil);
  vec3 ground = mix(vec3(0.030, 0.026, 0.020), vec3(0.95, 0.92, 0.86), paper);
  color = (ink + vec4(ground * halo, halo) * (1.0 - ink.a)) * free;
}`
