import { floatsOf, type Mark, PRESS } from './brush'
import { DoubleTarget, fullScreen, type Program, type Size, Target } from './gl'
import { leftAfter } from './numbers'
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
const GROOVE_DEPTH = 2.2
const MOST_PULL = 0.48
/** Share of the current's speed the groove takes on. */
const CARRIED = 0.12

/**
 * The surface, one step on. x is the height, y its speed, w the groove a
 * fingertip left. Eight neighbours keep rings round. The rim swallows ripples,
 * so none come back.
 */
const STEP_WATER = `
uniform sampler2D water;
uniform sampler2D current;
uniform vec2 drift;
uniform float pull;
uniform float keep;
uniform float hold;
uniform float close;
void main() {
  vec4 here = texture(water, uv);
  Near n = near(water);
  vec4 sides = n.right + n.left + n.above + n.below;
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
uniform sampler2D water;
uniform sampler2D before;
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

function makeBasin(gl: WebGL2RenderingContext, size: Size, isSimple: boolean) {
  const [width, height] = size
  const rows = rowsFor(height, isSimple)
  const cell = height / rows
  const grid: Size = [Math.max(1, Math.round(width / cell)), rows]
  return {
    size,
    cell,
    water: new DoubleTarget(gl, grid, 'four'),
    look: new Target(gl, grid, 'four'),
  }
}

/** The skin of the pond: a height for every spot, and its slope. */
export class Surface {
  readonly programs: readonly Program[]
  private gl: WebGL2RenderingContext
  private pressing: Strips
  private stepping: Program
  private looking: Program
  private basin: ReturnType<typeof makeBasin>

  constructor(gl: WebGL2RenderingContext, size: Size, isSimple: boolean) {
    this.gl = gl
    this.pressing = new Strips(gl, PRESS)
    this.stepping = fullScreen(gl, STEP_WATER)
    this.looking = fullScreen(gl, LOOK)
    this.programs = [this.pressing.program, this.stepping, this.looking]
    this.basin = makeBasin(gl, size, isSimple)
  }

  /** Slope, gathered light and groove, for whoever draws. */
  get look(): Target {
    return this.basin.look
  }

  refill(size: Size, isSimple: boolean) {
    this.basin.water.free()
    this.basin.look.free()
    this.basin = makeBasin(this.gl, size, isSimple)
  }

  /** Presses the marks in and moves on by one `STEP`. */
  step(marks: readonly Mark[], current: Target) {
    const { water, cell, size } = this.basin
    this.pressing.draw({ size }, floatsOf(marks), water.read)
    const [x, y] = current.texel
    this.stepping.advance(
      {
        water: water.read,
        current,
        texel: water.read.texel,
        drift: [x * STEP * CARRIED, y * STEP * CARRIED],
        pull: Math.min(MOST_PULL, pullFor(cell)),
        keep: leftAfter(STEP, RIPPLE_LIFE),
        hold: leftAfter(STEP, GROOVE_LIFE),
        close: GROOVE_CLOSING * STEP,
      },
      water
    )
  }

  /** `share` is how far the frame lies between the last two steps. */
  measure(clock: number, share: number) {
    const { water, look, size, cell } = this.basin
    this.looking.fill(
      {
        water: water.read,
        before: water.write,
        texel: look.texel,
        size,
        share,
        clock,
        cell,
        depth: GROOVE_DEPTH,
      },
      look
    )
  }
}
