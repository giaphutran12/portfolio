import { EYE, INKS } from './skin-shaders'

export const INK_VERTEX = `
layout(location = 0) in vec3 spot;
layout(location = 1) in vec2 place;
layout(location = 2) in vec3 tint;
layout(location = 3) in vec4 more;
${EYE}
out vec2 at;
out vec3 base;
out float light;
out vec2 sheet;
flat out float kind;
flat out float seed;
flat out float wide;
void main() {
  at = place;
  base = tint;
  kind = more.x;
  light = more.y;
  seed = more.z;
  wide = more.w;
  sheet = spot.xy;
  gl_Position = seen(spot);
}`

export const INK_FRAGMENT = `
in vec2 at;
in vec3 base;
in float light;
in vec2 sheet;
flat in float kind;
flat in float seed;
flat in float wide;
uniform vec3 camera;
uniform sampler2D brush;
uniform float flash;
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
  vec3 paint = base;
  float a = 1.0;
  float px = wide * camera.z;
  if (kind < 0.5) {
    float wash = grain(sheet / 46.0 + seed * 9.0) * 0.6 + grain(sheet / 17.0 + seed * 5.0) * 0.4 - 0.5;
    paint = mix(paint, paint * vec3(0.955, 0.915, 0.87), smoothstep(-0.02, 0.26, wash));
  } else if (kind < 1.5 || (kind > 2.5 && kind < 3.5)) {
    bool isFin = kind > 2.5;
    float v = at.y;
    float fine = smoothstep(1.5, 6.0, px);
    float wave = grain(vec2(at.x * 2.4 + seed * 5.0, seed * 3.0)) - 0.5;
    float across_ = v + wave * 0.22;
    float broad = grain(vec2(across_ * 2.3 + seed * 11.0, at.x * 1.6 + seed));
    float many = isFin ? 5.5 : 4.2;
    float thin = grain(vec2(across_ * many + seed * 7.0, at.x * 1.1 + seed * 2.0));
    vec3 dark = isFin ? vec3(0.83, 0.755, 0.68) : vec3(0.85, 0.795, 0.75);
    float shade = v * 0.42 + (broad - 0.5) * 1.5 + (isFin ? 0.62 - at.x * 1.5 : 0.36 - at.x * 0.8);
    paint = mix(paint, paint * dark, smoothstep(0.12, 0.40, shade));
    paint = mix(paint, paint * vec3(0.74, 0.69, 0.66), smoothstep(0.62, 0.95, shade));
    float strand = smoothstep(0.16, 0.05, abs(thin - 0.5)) * smoothstep(1.0, 0.45, at.x) * smoothstep(0.0, 0.10, at.x);
    paint = mix(paint, UMBER * max(light, 0.5), strand * (isFin ? 0.55 : 0.40) * fine * step(0.45, broad));
    float edge = 1.0 - abs(v);
    float pen = clamp((isFin ? 1.8 : 1.2) / max(wide * (1.0 - at.x * 0.6), 1.0), 0.0, 0.45) * mix(0.6, 1.4, broad);
    float broken = grain(vec2(at.x * 7.0 + seed * 3.0, sign(v) + seed));
    float press = isFin ? 0.85 : (v > 0.0 ? 0.9 : 0.45) * smoothstep(0.25, 0.55, broken);
    paint = mix(paint, LINE * 1.3, (1.0 - smoothstep(pen, pen + 0.10, edge)) * press * fine);
    if (isFin) paint = mix(paint, UMBER, 0.40 * smoothstep(0.14, 0.0, at.x));
  } else if (kind > 3.5 && kind < 4.5) {
    paint = mix(paint, paint * vec3(0.66, 0.60, 0.55), smoothstep(0.25, 0.55, at.y));
    paint = mix(paint, LINE, 0.7 * smoothstep(0.68, 0.86, abs(at.y)));
  } else if (kind > 6.5) {
    float ragged = grain(vec2(at.x * 5.0 + seed * 7.0, at.y * 2.0)) - 0.5;
    float ends = smoothstep(0.0, 0.25, at.x) * smoothstep(1.0, 0.7, at.x);
    a = 0.72 * ends * smoothstep(1.0, 0.25, abs(at.y) + ragged * 0.45);
  } else if (kind > 5.5) {
    color = vec4(paint, 1.0) * light * 0.5 * pow(max(0.0, 1.0 - at.y * at.y), 2.0);
    return;
  } else if (kind > 4.5) {
    float ray = textureLod(brush, vec2(at.x * 0.10 + seed, at.y * 0.12 + seed), 0.0).r;
    a = mix(0.95, 0.25, at.x) * mix(0.55, 1.0, smoothstep(0.35, 0.7, ray)) * smoothstep(1.0, 0.8, at.x);
    paint = mix(paint, paint * 0.62, smoothstep(0.55, 0.75, ray) * 0.6);
  }
  paint = far(paint, light);
  paint += flash * vec3(0.35, 0.36, 0.4) * light;
  color = vec4(paint, 1.0) * a;
}`
