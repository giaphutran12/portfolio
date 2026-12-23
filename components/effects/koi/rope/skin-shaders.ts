/**
 * How the rope is painted. All of it is drawn here: no picture is loaded.
 * `brush` is the studio's own brush: red bristles, green wash, blue paper.
 */

/** Page pixels to the screen, and the height that decides what is in front. */
export const EYE = `
uniform vec2 size;
uniform vec3 camera;
const float DEEP = 4000.0;
vec4 seen(vec3 spot) {
  vec2 at = (spot.xy - camera.xy) * camera.z + size * 0.5;
  return vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, clamp(-spot.z / DEEP, -1.0, 1.0), 1.0);
}`

/** The inks: cream, warm greys, and a brown that is nearly black. */
export const INKS = `
const vec3 CREAM = vec3(0.988, 0.952, 0.905);
const vec3 SAND = vec3(0.902, 0.812, 0.714);
const vec3 STONE = vec3(0.735, 0.665, 0.605);
const vec3 UMBER = vec3(0.500, 0.440, 0.400);
const vec3 LINE = vec3(0.105, 0.085, 0.074);
vec3 far(vec3 paint, float near) {
  float light = near * mix(0.78, 1.0, near);
  vec3 dim = paint * mix(0.98, 1.0, light) * light;
  return dim + vec3(0.036, 0.033, 0.032) * (1.0 - light) * step(0.001, light);
}
vec3 inks(float tone) {
  vec3 paint = mix(LINE, UMBER, smoothstep(0.0, 0.34, tone));
  paint = mix(paint, STONE, smoothstep(0.34, 0.62, tone));
  return mix(paint, CREAM, smoothstep(0.62, 0.92, tone));
}`

const SPINE = `
uniform sampler2D spine;
const float LINKS = 384.0;
vec4 link(float share, int row) {
  float place = clamp(share, 0.0, 1.0) * (LINKS - 1.0);
  int i = int(min(floor(place), LINKS - 2.0));
  return mix(texelFetch(spine, ivec2(i, row), 0), texelFetch(spine, ivec2(i + 1, row), 0), place - float(i));
}`

export const BODY_VERTEX = `
layout(location = 0) in vec2 grid;
uniform float swell;
${EYE}
${SPINE}
out float row;
out float turn;
out float wide;
out float dim;
out float gone;
out float along;
out vec3 facing;
out vec3 place;
void main() {
  vec4 spot = link(grid.x, 0);
  vec4 back = link(grid.x, 1);
  vec4 more = link(grid.x, 2);
  float next = link(grid.x + 0.004, 0).w, last = link(grid.x - 0.004, 0).w;
  vec2 gap = link(grid.x + 0.004, 0).xy - link(grid.x - 0.004, 0).xy;
  float slope = clamp((next - last) / max(length(gap), 1.0), -1.5, 1.5);
  vec3 tail = normalize(vec3(more.xy, 0.0));
  vec3 up = normalize(back.xyz - tail * dot(back.xyz, tail));
  vec3 side = cross(vec3(tail.x, -tail.y, 0.0), vec3(up.x, -up.y, up.z));
  side.y = -side.y;
  turn = (grid.y * 2.0 - 1.0) * 3.14159265;
  vec3 out_ = up * cos(turn) + side * sin(turn);
  float end = smoothstep(0.0, 0.004, grid.x);
  float half_ = spot.w * mix(0.6, 1.0, end) + swell;
  facing = normalize(out_ - tail * slope);
  row = back.w;
  wide = spot.w;
  dim = more.z;
  gone = more.w;
  along = grid.x;
  place = spot.xyz + out_ * half_;
  gl_Position = seen(place - vec3(0.0, 0.0, step(0.01, swell) * 6.0));
}`

export const BODY_FRAGMENT = `
in float row;
in float turn;
in float wide;
in float dim;
in float gone;
in float along;
in vec3 facing;
in vec3 place;
uniform vec4 pressA[4];
uniform vec4 pressB[4];
uniform float swell;
uniform float skin;
uniform float flash;
uniform vec3 camera;
uniform sampler2D brush;
out vec4 color;
${INKS}
const float PITCH = 0.2;
const float ROUND = 13.0;
const float BELLY = 2.36;

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1130) + 0.17);
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 57.31);
}

/** The scale on top at this place: how far to its edge, where in it, its name. */
void scaleAt(vec2 p, out float edge, out float under, out vec2 inside, out vec2 name) {
  float base = floor(p.x);
  edge = 9.0; under = 9.0;
  for (int i = 1; i >= 0; i--) {
    float k = base - float(i);
    float shift = 0.5 * mod(k, 2.0);
    float c = floor(p.y - shift);
    float y = (p.y - shift - c) * 2.0 - 1.0;
    float odd = hash(vec2(k, mod(c, ROUND)));
    float tip = k + 1.0 + pow(max(0.0, 1.0 - pow(abs(y + (odd - 0.5) * 0.16), 2.3)), 0.62) * (0.92 + 0.16 * odd);
    float gap = tip - p.x;
    if (gap > 0.0) {
      edge = gap;
      inside = vec2((p.x - k + 1.0) / 3.0, y);
      name = vec2(k, mod(c, ROUND));
      return;
    }
    under = min(under, -gap);
  }
  inside = vec2(0.5);
  name = vec2(0.0);
}

float light;
float hair(vec2 at) { return texture(brush, at).r; }

vec3 scales(float px) {
  float edge, under;
  vec2 inside, name;
  scaleAt(vec2(row, turn / 6.2831853 * ROUND), edge, under, inside, name);
  float odd = hash(name + 7.0);
  float unit = PITCH * wide;
  float out_ = edge * unit, below = under * unit;
  float bristle = hair(vec2(row * 0.05 + odd, turn * 0.36 + odd * 0.7));
  float wash = texture(brush, vec2(row * 0.021, turn * 0.21) + odd * 0.3).g;

  float lean = inside.y * sign(turn) * 0.16;
  float into = inside.x + lean + (bristle - 0.5) * 0.42 + (wash - 0.5) * 0.3 + (odd - 0.5) * 0.22;
  float cover = mix(1.04, 0.42, light);
  float tip = smoothstep(wide * 0.20, wide * 0.05, out_ + (wash - 0.5) * wide * 0.10);
  float top_ = mix(0.80, 0.90, wash) + 0.10 * tip * light;
  float tone = mix(0.68, top_, smoothstep(cover - 0.03, cover + 0.06, into));
  tone = mix(0.55, tone, smoothstep(cover - 0.30, cover - 0.22, into));
  tone = mix(0.40, tone, smoothstep(cover - 0.66, cover - 0.52, into));
  tone -= 0.09 * odd * odd;
  tone = mix(tone, 0.42, 0.75 * smoothstep(wide * 0.10, 0.0, below + (bristle - 0.5) * wide * 0.10));

  float fine = smoothstep(9.0, 26.0, px);
  float pen = wide * mix(0.012, 0.030, bristle) * mix(1.25, 0.72, light) + 0.35 / camera.z;
  float soft = 0.8 / camera.z;
  float rim = smoothstep(pen + soft, pen + soft * 2.0, out_) * smoothstep(wide * 0.075, wide * 0.035, out_);
  tone = mix(tone, 0.98, rim * 0.55 * smoothstep(0.1, 0.6, light));
  float fan = smoothstep(0.60, 0.72, hair(vec2(row * 0.02 + odd * 2.0, turn * 0.55 + inside.y * 0.02 + odd * 3.0)));
  tone -= fan * 0.07 * smoothstep(0.25, 0.5, inside.x);
  float vein = smoothstep(0.62, 0.80, hair(vec2(row * 0.03 + odd * 3.0, turn * 1.1 + odd)));
  tone -= vein * 0.10 * smoothstep(0.35, 0.6, inside.x);
  float line = 1.0 - smoothstep(pen - soft, pen + soft, out_);
  vec3 paint = inks(clamp(tone, 0.0, 1.0));
  paint = mix(paint, SAND, 0.20 * smoothstep(0.45, 0.8, wash));
  paint = mix(paint, mix(LINE, UMBER, 0.28 * bristle), line * mix(0.45, 0.93, fine));
  return paint;
}

vec3 plates(float px) {
  float around = (abs(turn) - 3.14159265) / (3.14159265 - BELLY);
  float bow = 1.15 * (1.0 - around * around);
  float at = (row - bow) / 2.25;
  float k = floor(at), x = at - k;
  float odd = hash(vec2(k, 3.0));
  float unit = PITCH * wide * 2.25;
  float bristle = hair(vec2(turn * 0.12 + odd, row * 0.10));
  float cross_ = hair(vec2(row * 0.05 + odd, turn * 0.62));
  float weave = smoothstep(0.60, 0.74, hair(vec2(row * 0.11 + odd, turn * 0.9))) + smoothstep(0.62, 0.76, hair(vec2(turn * 0.5, row * 0.42 + odd)));
  float tone = mix(0.64, 0.91, smoothstep(0.02, 0.50, x + (cross_ - 0.5) * 0.34)) + 0.05 * smoothstep(0.62, 0.95, x);
  tone = mix(tone, 0.62, smoothstep(0.62, 0.10, light + (bristle - 0.5) * 0.35) * 0.85);
  tone = mix(tone, 0.52, smoothstep(0.34, 0.0, light + (cross_ - 0.5) * 0.3) * 0.8);
  tone -= weave * 0.055 * smoothstep(0.95, 0.5, x);
  float pen = wide * mix(0.004, 0.017, bristle) + 0.35 / camera.z;
  float soft = 0.8 / camera.z;
  float below = x * unit, above = (1.0 - x) * unit;
  tone = mix(tone, 0.46, 0.6 * smoothstep(wide * 0.075, 0.0, below + (cross_ - 0.5) * wide * 0.06));
  vec3 paint = inks(clamp(tone, 0.0, 1.0));
  paint = mix(paint, SAND * mix(0.75, 1.0, light), 0.42 * smoothstep(0.95, 0.25, x) * smoothstep(0.55, 0.8, tone));
  float line = 1.0 - smoothstep(pen - soft, pen + soft, min(below * 1.4, above));
  return mix(paint, mix(LINE, UMBER, 0.3 * bristle), line * mix(0.50, 0.85, bristle));
}

/** Shadow a leg presses into the skin next to it. */
float pressed(float ragged) {
  float dark = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 a = pressA[i], b = pressB[i];
    if (a.w <= 0.5 || a.z < place.z - a.w) continue;
    vec2 way = b.xy - a.xy, off = place.xy + vec2(0.0, -a.w * 0.22) - a.xy;
    float t = clamp(dot(off, way) / max(dot(way, way), 1.0), 0.0, 1.0);
    float gap = length(off - way * t) - mix(a.w, b.w, t);
    dark = max(dark, 1.0 - smoothstep(-0.1, 0.75, gap / a.w + ragged));
  }
  return dark;
}

void main() {
  if (gone > 0.985) discard;
  float px = wide * camera.z;
  vec3 n = normalize(facing);
  if (swell > 0.0) {
    color = vec4(LINE * 0.55 * mix(0.6, 1.0, dim), 1.0) * (1.0 - smoothstep(0.6, 1.0, gone));
    return;
  }
  float rough = texture(brush, vec2(row * 0.017, turn * 0.17)).g - 0.5;
  light = clamp(dot(n, normalize(vec3(-0.16, -0.50, 0.85))) * 1.25 - 0.30 + rough * 0.26, 0.0, 1.0);
  float press = pressed((hair(vec2(row * 0.05, turn * 0.5)) - 0.5) * 0.7 + rough * 0.4);
  light *= 1.0 - 0.75 * press;

  float edge = abs(turn) - BELLY;
  float tooth = 0.05 * abs(sin(row * 1.5707963)) + 0.05 * rough;
  vec3 paint = edge + tooth < 0.0 ? scales(px) : plates(px);
  float seam = abs(edge + tooth) * wide;
  float soft = 0.8 / camera.z;
  float pen = wide * mix(0.004, 0.020, hair(vec2(row * 0.03, 0.4)));
  paint = mix(paint, inks(0.93), 0.6 * light * step(edge + tooth, 0.0) * smoothstep(wide * 0.11, wide * 0.05, seam));
  paint = mix(paint, UMBER * 0.75, 0.6 * step(0.0, edge + tooth) * smoothstep(wide * 0.10, 0.0, seam + rough * wide * 0.08));
  paint = mix(paint, LINE, 0.85 * (1.0 - smoothstep(pen - soft, pen + soft, seam)));
  paint = mix(paint, UMBER * 0.55, press * press * 0.5);

  if (skin < 0.99) {
    float ink = texture(brush, vec2(row * 0.0085 + 0.21, turn * 0.075 + 0.44)).g + (texture(brush, vec2(row * 0.05, turn * 0.3)).g - 0.5) * 0.12;
    float patch_ = smoothstep(0.55, 0.60, ink) * smoothstep(2.3, 1.7, abs(turn)) * (1.0 - skin);
    paint = mix(paint, mix(LINE, UMBER, 0.25 * light), patch_ * 0.93);
  }
  float rimInk = smoothstep(0.30, 0.04, n.z + rough * 0.22);
  paint = mix(paint, UMBER * 0.72, rimInk * 0.62);
  paint = far(paint, dim);
  paint += flash * vec3(0.9, 0.92, 1.0) * smoothstep(0.55, 0.0, n.z) * 0.8;
  float a = 1.0 - smoothstep(0.35, 0.95, gone + (texture(brush, vec2(row * 0.03, turn * 0.2)).g - 0.5) * 0.7 * step(0.001, gone));
  color = vec4(paint, 1.0) * a;
}`
