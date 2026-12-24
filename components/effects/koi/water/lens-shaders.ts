/**
 * What a body does to the picture of the page it passes over. Two maps, both
 * in pixels of the page, both telling where to look instead. A third one, the
 * travelling wave of the pond, comes on top: the same for a click and a body.
 *
 * `wrap` is the round skin. Whatever lies under a body is laid over the tube:
 * larger along the middle, squeezed toward the edges, and carried along with
 * the scales. It is nothing at the edge itself, so a stroke that runs onto the
 * body is never cut.
 *
 * `pull` is the page close by, drawn a little toward the body. It has no edge
 * anywhere, and closes behind the body like water.
 */

const TUBE = `
uniform sampler2D tubes;
uniform vec2 size;
uniform float top;
struct Spot { vec3 at; float half_; vec2 ahead; vec2 right; float slide; };
Spot spotAt(int row, float share) {
  int last = textureSize(tubes, 0).x - 1;
  int i = int(share * float(last) + 0.5);
  vec4 here = texelFetch(tubes, ivec2(i, row * 2), 0);
  vec2 near = texelFetch(tubes, ivec2(max(0, i - 1), row * 2), 0).xy;
  vec2 far = texelFetch(tubes, ivec2(min(last, i + 1), row * 2), 0).xy;
  Spot spot;
  spot.at = here.xyz;
  spot.half_ = here.w;
  spot.ahead = normalize(near - far + vec2(1e-5, 0.0));
  spot.right = vec2(-spot.ahead.y, spot.ahead.x);
  spot.slide = texelFetch(tubes, ivec2(i, row * 2 + 1), 0).x;
  return spot;
}
vec4 onMap(vec2 spot, float z) {
  vec2 share = vec2(spot.x, spot.y - top) / size;
  return vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, -z / 8192.0, 1.0);
}`

export const WRAP_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 who;
${TUBE}
out float side;
out float half_;
out float slide;
out vec2 right;
void main() {
  Spot spot = spotAt(int(who.x), grid.x);
  side = grid.y;
  half_ = spot.half_;
  slide = spot.slide;
  right = spot.right;
  gl_Position = onMap(spot.at.xy + spot.right * grid.y * spot.half_, spot.at.z + spot.half_);
}`

/** How much of itself the middle shows: 0.7 makes letters there 1.4 as large. */
const MIDDLE = 0.7
/** How far the skin carries a letter along, in half widths, at full speed. */
const CARRY = 0.42

export const WRAP_FRAGMENT = `
in float side;
in float half_;
in float slide;
in vec2 right;
out vec4 color;
void main() {
  float a = min(1.0, abs(side));
  float skin = a * ${MIDDLE} + (1.0 - ${MIDDLE}) * a * a * sqrt(a);
  vec2 out_ = normalize(right);
  vec2 across = out_ * sign(side) * (skin - a) * half_;
  float round_ = pow(1.0 - a * a, 0.75);
  float speed = slide / (160.0 + abs(slide));
  vec2 along = vec2(out_.y, -out_.x) * round_ * speed * half_ * ${CARRY};
  color = vec4(across - along, 1.0, 1.0);
}`

export const PULL_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 who;
${TUBE}
out float off;
out float half_;
out float reach;
out vec2 right;
void main() {
  Spot spot = spotAt(int(who.x), grid.x);
  half_ = spot.half_;
  reach = clamp(22.0 + spot.half_ * 1.0, 30.0, 60.0);
  float wide = half_ + reach;
  off = grid.y * wide;
  right = spot.right;
  gl_Position = onMap(spot.at.xy + spot.right * off, 0.0);
}`

export const PULL_FRAGMENT = `
in float off;
in float half_;
in float reach;
in vec2 right;
out vec4 color;
void main() {
  float far = abs(off), edge = max(half_, 0.01);
  float strong = min(12.0, half_ * 0.2);
  float inside = far / edge;
  float t = clamp((far - half_) / reach, 0.0, 1.0);
  float soft = 1.0 - t * t * (3.0 - 2.0 * t);
  float held = far < half_ ? inside * inside : soft;
  color = vec4(normalize(right) * sign(off) * strong * held, far < half_ ? 1.0 : soft, 1.0);
}`

/** The page gives way at once and comes back slowly, without swinging over. */
export const CLOSE = `
in vec2 uv;
uniform sampler2D before;
uniform sampler2D aim;
uniform float shift;
uniform vec2 pace;
out vec4 color;
void main() {
  vec2 from = uv - vec2(0.0, shift);
  vec2 was = from.y < 0.0 || from.y > 1.0 ? vec2(0.0) : texture(before, from).xy;
  vec3 want = texture(aim, uv).xyz;
  float far = length(want.xy);
  want.xy *= min(1.0, 17.0 / max(far, 1e-3));
  vec2 now = mix(was, want.xy, mix(pace.x, pace.y, clamp(want.z, 0.0, 1.0)));
  if (dot(now, now) < 1e-5) now = vec2(0.0);
  color = vec4(now, 0.0, 1.0);
}`

/**
 * For everything printed on the page: where to look for what stands here. Both
 * maps meet at the edge of a body whatever their share is, so small letters can
 * be bent less than large ones and still never tear.
 */
export const LENS = `
uniform sampler2D wrap;
uniform sampler2D pull;
uniform sampler2D waves;
/** A coarse map read as one smooth curve, so no letter shows its cells. */
vec2 smoothAt(sampler2D map, vec2 uv) {
  vec2 cells = vec2(textureSize(map, 0));
  vec2 at = uv * cells - 0.5, cell = floor(at), t = at - cell;
  vec2 a = (1.0 - t) * (1.0 - t) * (1.0 - t) / 6.0;
  vec2 b = (4.0 - 6.0 * t * t + 3.0 * t * t * t) / 6.0;
  vec2 d = t * t * t / 6.0, c = 1.0 - a - b - d;
  vec2 low = a + b, high = c + d;
  vec2 from = (cell - 0.5 + b / low) / cells, to = (cell + 1.5 + d / high) / cells;
  return low.y * (low.x * textureLod(map, from, 0.0).xy + high.x * textureLod(map, vec2(to.x, from.y), 0.0).xy)
    + high.y * (low.x * textureLod(map, vec2(from.x, to.y), 0.0).xy + high.x * textureLod(map, to, 0.0).xy);
}
vec2 lensAt(vec2 uv, float bend, float sway) {
  vec2 skin = textureLod(wrap, uv, 0.0).xy;
  vec2 near = abs(textureLod(pull, uv, 0.0).xy) + abs(textureLod(waves, uv, 0.0).xy);
  /** Most of the page lies still: it is read once, and that is all. */
  if (near.x + near.y < 0.02) return skin * bend;
  vec2 wave = smoothAt(waves, uv);
  /** Ten clicks in one place add up. Small crests pass, high ones are pressed. */
  wave /= 1.0 + length(wave) / 20.0;
  return (skin + smoothAt(pull, uv)) * bend - wave * sway;
}`
