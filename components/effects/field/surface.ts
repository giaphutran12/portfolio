import { floatsOf, type Mark, PRESS } from './brush'
import {
  type DoubleTarget,
  dropDouble,
  dropTarget,
  FULL_SCREEN,
  fill,
  makeDouble,
  makeTarget,
  Program,
  type Target,
  texelOf,
} from './gl'
import { Strips } from './strips'

/** Seconds per step. Always the same, whatever the screen refreshes at. */
export const STEP = 1 / 120
/** Pixels a second a ripple runs. A finger faster than this draws a V. */
export const RIPPLE_SPEED = 205
const PIXELS_PER_ROW = 2.8
const FEWEST_ROWS = 128
const MOST_ROWS = 384

/** Seconds: how long a ripple and a groove take to lose most of themselves. */
const RIPPLE_LIFE = 0.62
const GROOVE_LIFE = 2.3
/** The groove also closes from its edges, by this much a second. */
const GROOVE_CLOSING = 0.13
/** Share of the current's speed the groove takes on. */
const CARRIED = 0.12

/**
 * The surface, one step on. x is the height, y its speed, w the groove a
 * fingertip left. Eight neighbours keep rings round. The rim swallows ripples,
 * so none come back.
 */
const STEP_WATER = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform sampler2D water;
uniform sampler2D current;
uniform vec2 texel;
uniform vec2 drift;
uniform float pull;
uniform float keep;
uniform float hold;
uniform float close;
void main() {
  vec4 here = texture(water, uv);
  vec4 sides = texture(water, uv + vec2(texel.x, 0.0)) + texture(water, uv - vec2(texel.x, 0.0))
    + texture(water, uv + vec2(0.0, texel.y)) + texture(water, uv - vec2(0.0, texel.y));
  vec4 corners = texture(water, uv + texel) + texture(water, uv - texel)
    + texture(water, uv + vec2(texel.x, -texel.y)) + texture(water, uv + vec2(-texel.x, texel.y));
  vec4 around = (4.0 * sides + corners - 20.0 * here) / 6.0;
  float speed = (here.y + pull * around.x + 0.035 * around.y - 0.0011 * here.x) * keep;
  float height = (here.x + speed) * 0.9994;
  float groove = texture(water, uv - texture(current, uv).xy * drift).w + 0.004 * around.w;
  groove = max(0.0, groove * hold - close);
  vec2 rim = smoothstep(vec2(0.0), texel * 14.0, uv) * smoothstep(vec2(0.0), texel * 14.0, 1.0 - uv);
  float free = mix(0.9, 1.0, rim.x * rim.y);
  color = vec4(height * free, speed * free, 0.0, groove);
}`

/**
 * What the light and everything below needs: xy the slope, z how strongly the
 * surface gathers light, w the groove. A slow swell keeps still water alive.
 */
const LOOK = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform sampler2D water;
uniform sampler2D before;
uniform vec2 texel;
uniform vec2 size;
uniform float share;
uniform float clock;
uniform float cell;
uniform float depth;
vec4 at(vec2 place) {
  vec4 w = mix(texture(before, place), texture(water, place), share);
  return vec4(w.x - depth * w.w, 0.0, 0.0, w.w);
}
vec2 wave(vec2 p, vec2 way, float turn, float tall) {
  return way * cos(dot(p, way) + turn) * tall;
}
vec2 swell(vec2 p) {
  p += 46.0 * vec2(sin(p.y * 0.0061 + clock * 0.13), sin(p.x * 0.0047 - clock * 0.11));
  vec2 slope = wave(p, vec2(0.0052, 0.0088), clock * 0.42, 2.6);
  slope += wave(p, vec2(-0.0101, 0.0071), clock * 0.51 + 1.7, 1.5);
  slope += wave(p, vec2(0.0163, 0.0124), -clock * 0.62 + 4.1, 0.8);
  slope += wave(p, vec2(-0.0072, 0.0251), clock * 0.74 + 2.6, 0.45);
  return slope;
}
void main() {
  vec4 here = at(uv);
  vec4 r = at(uv + vec2(texel.x, 0.0)), l = at(uv - vec2(texel.x, 0.0));
  vec4 t = at(uv + vec2(0.0, texel.y)), b = at(uv - vec2(0.0, texel.y));
  vec2 slope = vec2(r.x - l.x, t.x - b.x) / (2.0 * cell);
  float gather = (r.x + l.x + t.x + b.x - 4.0 * here.x) / (cell * cell);
  color = vec4(slope + swell(uv * size), gather, here.w);
}`

const DEPTH = 2.2

export function rowsFor(height: number, isSimple = false): number {
  const most = isSimple ? MOST_ROWS / 2 : MOST_ROWS
  return Math.round(
    Math.max(FEWEST_ROWS, Math.min(most, height / PIXELS_PER_ROW))
  )
}

/** Share of the next cell a ripple crosses in one step, squared. Below 0.5. */
export function pullFor(cell: number): number {
  return ((RIPPLE_SPEED * STEP) / cell) ** 2
}

/** The skin of the pond: a height for every spot, and its slope. */
export class Surface {
  readonly gl: WebGL2RenderingContext
  readonly programs: readonly Program[]
  private water: DoubleTarget | null = null
  /** Slope, gathered light and groove, for whoever draws. */
  look: Target | null = null
  private step_: Program
  private look_: Program
  private pressing: Strips
  private size: [number, number] = [1, 1]
  private cell = 1

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.pressing = new Strips(gl, PRESS)
    this.step_ = new Program(gl, FULL_SCREEN, STEP_WATER)
    this.look_ = new Program(gl, FULL_SCREEN, LOOK)
    this.programs = [this.step_, this.look_, this.pressing.program]
  }

  resize(width: number, height: number, isSimple: boolean) {
    this.drop()
    const rows = rowsFor(height, isSimple)
    this.size = [width, height]
    this.cell = height / rows
    const columns = Math.max(1, Math.round(width / this.cell))
    this.water = makeDouble(this.gl, columns, rows, 'four')
    this.look = makeTarget(this.gl, columns, rows, 'four')
  }

  /** Presses the marks in and moves on by one `STEP`. */
  step(marks: readonly Mark[], current: Target) {
    const { gl, water, cell } = this
    if (!water) return
    this.pressing.draw({ size: this.size }, floatsOf(marks), water.read)
    const [x = 0, y = 0] = texelOf(current)
    this.step_.use({
      water: water.read,
      current,
      texel: texelOf(water.read),
      drift: [x * STEP * CARRIED, y * STEP * CARRIED],
      pull: Math.min(0.48, pullFor(cell)),
      keep: Math.exp(-STEP / RIPPLE_LIFE),
      hold: Math.exp(-STEP / GROOVE_LIFE),
      close: GROOVE_CLOSING * STEP,
    })
    fill(gl, water.write)
    water.swap()
  }

  /** `share` is how far the frame lies between the last two steps. */
  measure(clock: number, share: number) {
    const { gl, water, look, size, cell } = this
    if (!(water && look)) return
    this.look_.use({
      water: water.read,
      before: water.write,
      texel: texelOf(look),
      size,
      share,
      clock,
      cell,
      depth: DEPTH,
    })
    fill(gl, look)
  }

  drop() {
    if (this.water) dropDouble(this.gl, this.water)
    if (this.look) dropTarget(this.gl, this.look)
    this.water = null
    this.look = null
  }
}
