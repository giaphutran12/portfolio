import { EYE, INKS } from './skin-shaders'

export const LEG_VERTEX = `
layout(location = 0) in vec3 spot;
layout(location = 1) in vec3 way;
layout(location = 2) in vec2 skinAt;
layout(location = 3) in vec4 more;
uniform float swell;
${EYE}
out vec3 facing;
out vec2 at;
flat out float kind;
flat out float seed;
out float dim;
flat out float wide;
void main() {
  facing = way;
  at = skinAt;
  kind = more.x;
  seed = more.y;
  dim = more.z;
  wide = more.w;
  float line = swell * (more.x > 1.5 ? 0.85 - 0.8 * skinAt.x : 1.0);
  gl_Position = seen(spot + way * line - vec3(0.0, 0.0, step(0.01, swell) * 5.0));
}`

export const LEG_FRAGMENT = `
in vec3 facing;
in vec2 at;
flat in float kind;
flat in float seed;
in float dim;
flat in float wide;
uniform float swell;
uniform float flash;
uniform vec3 camera;
uniform sampler2D brush;
out vec4 color;
${INKS}
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1130) + 0.17);
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 57.31);
}
float grain(vec2 p) {
  vec2 c = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(c), hash(c + vec2(1.0, 0.0)), f.x), mix(hash(c + vec2(0.0, 1.0)), hash(c + 1.0), f.x), f.y);
}
void main() {
  if (swell > 0.0) { color = vec4(LINE * 0.6 * mix(0.6, 1.0, dim), 1.0); return; }
  vec3 n = normalize(facing);
  float px = wide * camera.z;
  float fine = smoothstep(5.0, 14.0, px);
  float many = kind < 0.5 ? 26.0 : 15.0;
  float teeth = grain(vec2(at.x * many + seed * 7.0, at.y * 0.9)) * 0.62 + grain(vec2(at.x * many * 2.3, at.y * 1.4 + seed * 3.0)) * 0.38;
  float long_ = textureLod(brush, vec2(at.x * 0.22 + seed, at.y * 0.10), 1.0).r;
  float wash = textureLod(brush, vec2(at.x * 0.29 + seed, at.y * 0.11), 1.0).g;
  float light = dot(n, normalize(vec3(-0.42, -0.72, 0.55)));
  vec3 paint;
  if (kind < 0.5) {
    vec2 cell = vec2(at.x * 8.6, at.y / 6.2831853 * 14.0);
    float edge = 9.0, odd = 0.0, under = 9.0;
    float base = floor(cell.x);
    for (int i = 1; i >= 0; i--) {
      float k = base - float(i);
      float shift = 0.5 * mod(k, 2.0);
      float c = floor(cell.y - shift);
      float y = (cell.y - shift - c) * 2.0 - 1.0;
      float h = hash(vec2(k, mod(c, 14.0)) + seed);
      float gap = k + 1.0 + pow(max(0.0, 1.0 - pow(abs(y + (h - 0.5) * 0.3), 2.4)), 0.6) * (0.80 + 0.35 * h) - cell.x;
      if (gap > 0.0) { edge = gap; odd = h; break; }
      under = min(under, -gap);
    }
    float shade = light + (teeth - 0.5) * 0.46 + (wash - 0.5) * 0.50 - odd * 0.14 - 0.16 * smoothstep(0.35, 0.0, under);
    float tone = mix(0.68, 0.94, smoothstep(0.48, 0.60, shade));
    tone = mix(0.50, tone, smoothstep(0.22, 0.32, shade));
    tone = mix(0.30, tone, smoothstep(-0.16, -0.02, shade));
    paint = inks(tone);
    paint = mix(paint, SAND, 0.24 * smoothstep(0.5, 0.8, wash));
    float bare = mix(0.45, 1.0, smoothstep(0.72, 0.48, wash));
    float pen = 0.05 + 0.10 * long_;
    float blur = clamp(fwidth(cell.x) + fwidth(cell.y) * 0.5, 0.03, 0.5);
    float line = (1.0 - smoothstep(pen, pen + 0.05 + blur, edge)) * smoothstep(0.75, 0.25, blur) * smoothstep(-0.25, 0.25, light) * bare;
    paint = mix(paint, mix(UMBER, LINE, 0.45), line * 0.85 * fine);
    float joint = min(abs(at.x - 1.0), abs(at.x - 2.0));
    float fold = smoothstep(0.62, 0.76, grain(vec2(at.x * 26.0, at.y * 0.8 + seed))) * smoothstep(0.30, 0.05, joint);
    paint = mix(paint, UMBER * 0.8, fold * 0.60 * fine);
  } else if (kind < 1.5) {
    float shade = light + (teeth - 0.5) * 0.95 + (wash - 0.5) * 0.2;
    float tone = mix(0.68, 0.95, smoothstep(0.40, 0.52, shade));
    tone = mix(0.50, tone, smoothstep(0.08, 0.18, shade));
    tone = mix(0.30, tone, smoothstep(-0.34, -0.18, shade));
    paint = inks(tone);
    float ring = grain(vec2(at.x * 17.0 + seed * 5.0, at.y * 0.7 + seed));
    float fold = smoothstep(0.10, 0.02, abs(ring - 0.52)) * smoothstep(-0.2, 0.3, light);
    paint = mix(paint, UMBER * 0.85, fold * 0.62 * fine);
    float cuff = smoothstep(1.13, 1.17, at.x);
    paint = mix(paint, LINE, cuff * 0.85 * fine);
  } else {
    float place = sin(at.y) + (grain(vec2(at.y * 5.0, at.x * 2.0 + seed)) - 0.5) * 0.16;
    float tone = mix(0.95, 0.99, smoothstep(-0.7, -0.4, place));
    tone = mix(tone, 0.66, smoothstep(0.02, 0.14, place) * smoothstep(0.62, 0.48, place) * smoothstep(1.0, 0.7, at.x));
    tone = mix(tone, 0.90, smoothstep(0.48, 0.60, place));
    paint = mix(inks(tone), SAND, 0.25 * smoothstep(0.5, 0.0, at.x));
    paint = mix(paint, LINE, (1.0 - smoothstep(0.03, 0.09, at.x)) * 0.85);
  }
  float rim = smoothstep(0.46, 0.12, n.z + (teeth - 0.5) * 0.34) * (kind > 1.5 ? 0.5 : 1.0);
  paint = mix(paint, LINE, rim * 0.74);
  float lit = clamp(dim * 1.24 + 0.16 * step(0.02, 1.0 - dim), 0.0, 1.0);
  if (kind > 1.5) lit = min(1.0, lit * 1.25);
  paint = far(paint, lit);
  paint += flash * vec3(0.9, 0.92, 1.0) * smoothstep(0.55, 0.0, n.z) * 0.8;
  color = vec4(paint, 1.0);
}`
