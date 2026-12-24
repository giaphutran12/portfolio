import type { Shape } from './strips'
import { STRIDE } from './wireframe'

const PIECES = 4
const CORNERS = (PIECES + 1) * 2

/**
 * Each span between two points becomes one smooth strip of triangles. The lines
 * lie on the floor of the pond, so the slope of the water above moves them.
 */
const VERTEX = `
precision highp float;
precision highp sampler2D;
layout(location = 0) in vec3 a;
layout(location = 1) in vec3 b;
layout(location = 2) in vec3 c;
layout(location = 3) in vec3 d;
uniform sampler2D surface;
uniform vec2 size;
uniform float ratio;
out float side;
out float gather;
out vec2 place;

vec2 curve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
  return 0.5 * (2.0 * p1 + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t
    + (3.0 * p1 - p0 - 3.0 * p2 + p3) * t * t * t);
}
vec3 seen(vec2 p) {
  vec3 water = textureLod(surface, vec2(p.x, size.y - p.y) / size, 0.0).xyz;
  water.xy *= min(1.0, 0.22 / max(length(water.xy), 1e-4));
  return vec3(p - vec2(water.x, -water.y) * 52.0, water.z);
}

void main() {
  float t = float(gl_VertexID / 2) / ${PIECES}.0;
  side = gl_VertexID % 2 == 0 ? -1.0 : 1.0;
  if (b.z != c.z) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 p0 = a.z == b.z ? a.xy : b.xy;
  vec2 p3 = d.z == c.z ? d.xy : c.xy;
  vec3 bent = seen(curve(p0, b.xy, c.xy, p3, t));
  vec2 here = bent.xy;
  vec2 ahead = seen(curve(p0, b.xy, c.xy, p3, t + 0.12)).xy - here;
  vec2 across = normalize(vec2(-ahead.y, ahead.x) + 1e-5);
  gather = bent.z;
  here += across * side * (0.5 + 1.0 / ratio);
  place = here / size;
  gl_Position = vec4(place.x * 2.0 - 1.0, 1.0 - place.y * 2.0, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
precision highp sampler2D;
in float side;
in float gather;
in vec2 place;
uniform sampler2D ink;
uniform vec2 size;
uniform float ratio;
uniform float strength;
uniform float bar;
out vec4 color;
void main() {
  float reach = 0.5 + 1.0 / ratio;
  float edge = smoothstep(reach, reach - 1.2 / ratio, abs(side) * reach);
  float lit = texture(ink, vec2(place.x, 1.0 - place.y)).x;
  float glow = clamp(lit * 0.5 + gather * 2.0, 0.0, 1.0);
  float open = smoothstep(bar + 8.0, bar + 150.0, place.y * size.y);
  float bright = edge * mix(0.17, 0.32, glow) * strength * open;
  color = vec4(mix(vec3(0.784, 0.663, 0.494), vec3(0.92, 0.77, 0.55), glow) * bright, bright);
}`

/** Lines never add to the water's light: the brighter of the two shows. */
export const RIBBONS: Shape = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  corners: CORNERS,
  inputs: 4,
  floatsPerInput: STRIDE,
  floatsPerStrip: STRIDE,
  blend: 'brightest',
}
