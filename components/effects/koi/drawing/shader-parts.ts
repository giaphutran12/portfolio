/**
 * The one brush. Koi and dragon, body, head, legs, fins and hair are all
 * painted with what is in here: flat paint or bare ground, nothing between.
 * Light only decides which of the two a place gets, and the bristles that
 * tear the edge between them are fixed to the skin, so they never crawl.
 */

export const CANVAS = `
uniform vec2 size;
uniform float top;
vec4 onCanvas(vec3 spot, float back) {
  vec2 share = vec2(spot.x, spot.y - top) / size;
  return vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, (back - spot.z) / 8192.0, 1.0);
}`

export const ALONG = `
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
}`

export const SKIN = `
uniform sampler2D bones;
uniform int row;
struct Skin { vec4 here; vec4 girth; vec3 ahead; vec3 right; vec3 up; vec3 side; float taper; };
Skin skinAt(float share) {
  float e = 0.35 / float(textureSize(bones, 0).x);
  float nearer = max(0.0, share - e), farther = min(1.0, share + e);
  vec4 near = along(bones, row, nearer), far = along(bones, row, farther);
  Skin skin;
  skin.here = along(bones, row, share);
  skin.girth = along(bones, row + 1, share);
  skin.ahead = normalize(near.xyz - far.xyz);
  skin.right = normalize(vec3(-skin.ahead.y, skin.ahead.x, 0.0));
  vec3 lift = cross(skin.ahead, skin.right);
  skin.up = lift * cos(skin.here.w) + skin.right * sin(skin.here.w);
  skin.side = cross(skin.ahead, skin.up);
  float narrows = along(bones, row + 1, nearer).x - along(bones, row + 1, farther).x;
  skin.taper = clamp(narrows / max(0.5, distance(near.xyz, far.xyz)), -1.0, 1.0);
  return skin;
}`

export const WIND = `
uniform float clock;
uniform vec2 breeze;
float blowing() { return min(1.4, length(breeze)); }`

export const PAINT = `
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
float rounded(vec3 n, float dry) {
  return smoothstep(-0.25, 0.85, dot(n, normalize(vec3(-0.25, -0.45, 0.85))) + (dry - 0.5) * 0.35);
}
/** From one coat to the other in patches that spread like wet ink. */
float spread_(float share, float noise) {
  return smoothstep(-0.04, 0.04, share * 1.24 - 0.12 - noise);
}`
