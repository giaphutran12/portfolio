import type { Blend } from './strips'
import type { Piece } from './stroke'

/** Floats per mark: the piece, then four numbers the kind of brush reads. */
const FLOATS_PER_MARK = 8
const MOST_MARKS = 96

export interface Mark extends Piece {
  /** Pixels from the middle of the stroke to where it is soft. */
  radius: number
  /** See the fragment shaders: what these mean depends on the brush. */
  one: number
  two: number
  three: number
}

const VERTEX = `
precision highp float;
layout(location = 0) in vec4 piece;
layout(location = 1) in vec4 more;
uniform vec2 size;
out vec2 place;
flat out vec4 path;
flat out vec4 mark;
void main() {
  path = piece;
  mark = more;
  vec2 way = piece.zw - piece.xy;
  float far = length(way);
  way = far > 1e-4 ? way / far : vec2(1.0, 0.0);
  vec2 across = vec2(-way.y, way.x);
  float reach = more.x * 3.6;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  place = piece.xy + way * mix(-reach, far + reach, corner.x) + across * mix(-reach, reach, corner.y);
  gl_Position = vec4(place.x / size.x * 2.0 - 1.0, 1.0 - place.y / size.y * 2.0, 0.0, 1.0);
}`

/**
 * `dose` adds up over touching pieces to one even line, with no dots where they
 * meet. `near` is the plain distance shape, for things that must not add up.
 */
const HEAD = `
precision highp float;
in vec2 place;
flat in vec4 path;
flat in vec4 mark;
out vec4 color;
float bell(float x) { float q = x * x; return sign(x) * sqrt(1.0 - exp(-q * (1.2732 + 0.14 * q) / (1.0 + 0.14 * q))); }
float near(float radius) {
  vec2 p = place - path.xy, way = path.zw - path.xy;
  vec2 away = p - way * clamp(dot(p, way) / max(dot(way, way), 1e-6), 0.0, 1.0);
  return exp(-dot(away, away) / (2.0 * radius * radius));
}
float dose(float radius) {
  vec2 p = place - path.xy, way = path.zw - path.xy;
  float far = max(length(way), 1e-4);
  way /= far;
  float on = dot(p, way), off = dot(p, vec2(-way.y, way.x));
  float soft = radius * 1.41421;
  return 0.5 * (bell((far - on) / soft) + bell(on / soft)) * exp(-off * off / (soft * soft));
}`

/** On the water: one is the push, two the groove, three 1 for a round drop. */
const PRESS_SHADER = `${HEAD}
void main() {
  float radius = mark.x;
  float far = distance(path.xy, path.zw);
  float share = far > radius * 0.25 ? dose(radius) * radius * 2.5066 / far : near(radius);
  if (mark.w > 0.5) {
    vec2 away = (place - path.xy) / radius;
    share = (1.0 - 0.5 * dot(away, away)) * near(radius);
  }
  color = vec4(0.0, -mark.y * share, 0.0, mark.z * near(radius * 0.62));
}`

/** On the current: one and two are its new speed, three how firmly it takes. */
const STIR_SHADER = `${HEAD}
void main() {
  color = vec4(mark.yz, 0.0, mark.w * near(mark.x));
}`

/** In the ink: one is how much, two how warm. */
const INK_SHADER = `${HEAD}
void main() {
  color = vec4(mark.yz * dose(mark.x), 0.0, 1.0);
}`

const brushOf = (fragment: string, blend: Blend) => ({
  vertex: VERTEX,
  fragment,
  corners: 4,
  inputs: 2,
  floatsPerInput: 4,
  floatsPerStrip: FLOATS_PER_MARK,
  blend,
})

export const PRESS = brushOf(PRESS_SHADER, 'addButDeepestAlpha')
export const STIR = brushOf(STIR_SHADER, 'cover')
export const INK = brushOf(INK_SHADER, 'add')

export const floatsOf = (marks: readonly Mark[]) =>
  Float32Array.from(
    marks
      .slice(0, MOST_MARKS)
      .flatMap(({ from, to, radius, one, two, three }) => [
        ...[from.x, from.y, to.x, to.y],
        ...[radius, one, two, three],
      ])
  )
