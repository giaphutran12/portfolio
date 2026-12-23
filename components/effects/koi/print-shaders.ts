/**
 * What is printed on the page, as it looks round and under a body: words, thin
 * lines, films and photos. All of them look through the same lens.
 */
import { LENS } from './lens-shaders'
import { FLOATS, INKS, SHADE, WISPS } from './pond-shaders'
import { PAPER } from './water-shaders'

/** Page pixels round a film or a line in which it may still be bent. */
export const ROOM = 56

export const BOX_VERTEX = `
uniform vec2 size;
uniform vec4 box;
uniform float room;
out vec2 place;
out vec2 local;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  place = box.xy - room + corner * (box.zw + room * 2.0);
  local = (place - box.xy) / box.zw;
  gl_Position = vec4(place / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`

/**
 * Letters are always whole and always in full ink. On the paint of a body they
 * take the colour of the ground, elsewhere they keep their own. Which of the
 * two it is comes from the paint in general, not from single scales; those are
 * left out right under a stroke, so nothing crosses it.
 */
const PRINT = `
uniform sampler2D ink;
uniform sampler2D trace;
uniform sampler2D brush;
uniform vec2 size;
uniform float ratio;
uniform float top;
uniform float clock;
uniform float broad;
uniform float least;
${PAPER}
${FLOATS}
${INKS}
${WISPS}
${SHADE}
${LENS}
float paintedAt(vec2 uv) {
  vec2 cell = exp2(broad) * 0.5 / vec2(textureSize(ink, 0));
  vec4 sum = textureLod(ink, uv + cell * vec2(1.0, 0.4), broad)
    + textureLod(ink, uv + cell * vec2(-0.4, 1.0), broad)
    + textureLod(ink, uv + cell * vec2(-1.0, -0.4), broad)
    + textureLod(ink, uv + cell * vec2(0.4, -1.0), broad);
  return (sum.r + sum.g) / max(sum.a, 0.02);
}
/** Whether a letter here lies on a body, and whether on its paint. */
vec2 bodyAt(vec2 uv) {
  /** The outline without its loose hairs: letters change ink along this one. */
  float whole = 0.0, tone = 0.0;
  if (textureLod(ink, uv, 3.0).a > 0.0) {
    whole = (textureLod(ink, uv, 2.0).a * 2.0 + textureLod(ink, uv, 3.0).a) / 3.0;
    tone = paintedAt(uv);
  }
  float crisp = max(fwidth(whole), 1e-3) * 0.75;
  float sharp = max(fwidth(tone), 1e-3) * 0.75;
  return vec2(smoothstep(0.52 - crisp, 0.52 + crisp, whole), smoothstep(least - sharp, least + sharp, tone));
}
vec4 print(vec2 place, vec2 uv, vec2 body, vec3 own, float letter, float near) {
  float paper = paperAt(place.y + top), on = body.x, painted = body.y;
  vec3 ground = groundAt(place.y + top), pen = inkAt(paper);
  float skin = smoothstep(0.0, 0.3, textureLod(ink, uv, 1.0).a);
  float left = inkLeft(trace, brush, uv, vec2(place.x, place.y + top), size, clock);
  float wet = smoothstep(0.46, 0.54, left) * (1.0 - on);
  vec3 seen = mix(own, ground, max(on * painted, wet));
  vec4 under = vec4(0.0);
  if (skin + on > 0.0) {
    vec4 fallen = shadeAt(ink, uv, size, paper);
    vec3 bare = mix(ground, fallen.rgb, fallen.a);
    under = vec4(mix(bare, mix(ground, pen, painted), on), 1.0) * near * mix(skin, 1.0, on);
  }
  return (vec4(seen, 1.0) * letter + under * (1.0 - letter)) * open(place);
}`

export const WORDS = `
in vec2 place;
in vec2 local;
uniform sampler2D words;
uniform vec4 box;
uniform float halo;
uniform float bend;
uniform float sway;
out vec4 color;
${PRINT}
void main() {
  vec2 uv = vec2(place.x, size.y - place.y) / size;
  vec2 from = local + lensAt(uv, bend, sway) / box.zw;
  vec2 dx = dFdx(from), dy = dFdy(from);
  dx *= min(1.0, 5.0 / max(length(dx * box.zw) * ratio, 1e-4));
  dy *= min(1.0, 5.0 / max(length(dy * box.zw) * ratio, 1e-4));
  vec4 letter = textureGrad(words, from, dx, dy);
  float near = smoothstep(0.012, 0.11, textureLod(words, from, halo).a);
  vec2 body = bodyAt(uv);
  if (letter.a + near < 0.004) { color = vec4(0.0); return; }
  vec3 own = letter.a > 0.004 ? letter.rgb / letter.a : vec3(0.5);
  color = print(place, uv, body, own, letter.a, near);
}`

/** A thin line of the page, worked out for every pixel, so it stays sharp. */
export const RULE = `
in vec2 place;
in vec2 local;
uniform vec4 box;
uniform vec4 paint;
out vec4 color;
${PRINT}
float between_(float at, float low, float high) {
  float soft = max(length(vec2(dFdx(at), dFdy(at))), 1e-4);
  soft = min(soft, 4.0 / ratio);
  return clamp((at - low) / soft + 0.5, 0.0, 1.0) - clamp((at - high) / soft + 0.5, 0.0, 1.0);
}
void main() {
  vec2 uv = vec2(place.x, size.y - place.y) / size;
  vec2 from = place + lensAt(uv, 1.0, 1.0);
  float a = between_(from.y, box.y, box.y + box.w) * between_(from.x, box.x, box.x + box.z);
  float off = max(max(box.y - from.y, from.y - box.y - box.w), max(box.x - from.x, from.x - box.x - box.z));
  float near = smoothstep(3.0, 1.2, off);
  vec2 body = bodyAt(uv);
  if (a + near < 0.004) { color = vec4(0.0); return; }
  color = print(place, uv, body, paint.rgb, a * paint.a, near * paint.a);
}`

/**
 * A film or a photo. Clear where nothing bends it: there the page shows its
 * own. Where the lens moves its edge inward, the ground shows instead.
 */
export const FILM = `
in vec2 place;
in vec2 local;
uniform sampler2D film;
uniform vec2 size;
uniform float ratio;
uniform float top;
uniform vec4 box;
uniform vec2 crop;
uniform vec2 lean;
uniform float corner;
uniform float bend;
uniform float sway;
out vec4 color;
${PAPER}
${INKS}
${LENS}
${FLOATS}
float insideAt(vec2 spot) {
  vec2 q = abs(spot - box.xy - box.zw * 0.5) - box.zw * 0.5 + corner;
  float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  return clamp(0.5 - far * ratio, 0.0, 1.0);
}
void main() {
  vec2 uv = vec2(place.x, size.y - place.y) / size;
  vec2 bent = lensAt(uv, bend, sway);
  vec2 dx = dFdx(place) / box.zw * crop, dy = dFdy(place) / box.zw * crop;
  float moved = smoothstep(0.02, 0.3, length(bent)) * open(place);
  if (moved <= 0.0) discard;
  vec2 from = place + bent;
  float here = insideAt(place), there = insideAt(from);
  vec2 share = clamp((from - box.xy) / box.zw, 0.0, 1.0);
  vec3 seen = textureGrad(film, share * crop + (1.0 - crop) * lean, dx, dy).rgb;
  vec4 made = vec4(seen, 1.0) * there + vec4(groundAt(place.y + top), 1.0) * here * (1.0 - there);
  color = made * moved;
}`
