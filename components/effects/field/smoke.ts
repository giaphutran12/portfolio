import { floatsOf, INK, type Mark, STIR } from './brush'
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

/**
 * Stable fluids, after the simulation the old site used (Pavel Dobryakov's
 * WebGL-Fluid-Simulation, MIT). One texture carries ink and warmth.
 */

const HEAD = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform vec2 texel;
`

const ADVECT = `${HEAD}
uniform sampler2D velocity;
uniform float dt;
uniform float keep;
void main() {
  vec2 back = uv - dt * texture(velocity, uv).xy * texel;
  color = vec4(texture(velocity, back).xy * keep, 0.0, 1.0);
}`

/**
 * Carries the ink. It never quite clears: a trace of it hangs in the water, and
 * whatever was stirred settles back to that.
 */
const CARRY = `${HEAD}
uniform sampler2D velocity;
uniform sampler2D ink;
uniform vec2 size;
uniform vec2 keep;
uniform float dt;
uniform float clock;
uniform float trace;
float hanging(vec2 p) {
  p += 90.0 * vec2(sin(p.y * 0.0043 + clock * 0.05), sin(p.x * 0.0037 - clock * 0.04));
  p += 34.0 * vec2(sin(p.y * 0.0131 - clock * 0.07), sin(p.x * 0.0117 + clock * 0.06));
  float cloud = sin(p.x * 0.0046 + clock * 0.03) * sin(p.y * 0.0063 - clock * 0.02);
  cloud += 0.5 * sin(p.x * 0.0098 - p.y * 0.0071 + clock * 0.05);
  return smoothstep(0.05, 1.3, cloud);
}
void main() {
  vec2 back = uv - dt * texture(velocity, uv).xy * texel;
  vec2 rest = vec2(trace * hanging(uv * size), 0.0);
  color = vec4(mix(rest, texture(ink, back).xy, keep), 0.0, 1.0);
}`

const CURL = `${HEAD}
uniform sampler2D velocity;
void main() {
  float l = texture(velocity, uv - vec2(texel.x, 0.0)).y;
  float r = texture(velocity, uv + vec2(texel.x, 0.0)).y;
  float t = texture(velocity, uv + vec2(0.0, texel.y)).x;
  float b = texture(velocity, uv - vec2(0.0, texel.y)).x;
  color = vec4(0.5 * (r - l - t + b), 0.0, 0.0, 1.0);
}`

/** Keeps curls turning, and lets the slope of the surface slide the ink. */
const SWIRL = `${HEAD}
uniform sampler2D velocity;
uniform sampler2D curl;
uniform sampler2D surface;
uniform float strength;
uniform float slide;
uniform float sink;
uniform float dt;
void main() {
  float l = texture(curl, uv - vec2(texel.x, 0.0)).x;
  float r = texture(curl, uv + vec2(texel.x, 0.0)).x;
  float t = texture(curl, uv + vec2(0.0, texel.y)).x;
  float b = texture(curl, uv - vec2(0.0, texel.y)).x;
  float c = texture(curl, uv).x;
  vec2 force = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  force = force / (length(force) + 1e-4) * strength * c * vec2(1.0, -1.0);
  force -= slide * texture(surface, uv).xy;
  force.y -= sink;
  color = vec4(clamp(texture(velocity, uv).xy + force * dt, -320.0, 320.0), 0.0, 1.0);
}`

const DIVERGENCE = `${HEAD}
uniform sampler2D velocity;
void main() {
  float l = texture(velocity, uv - vec2(texel.x, 0.0)).x;
  float r = texture(velocity, uv + vec2(texel.x, 0.0)).x;
  float t = texture(velocity, uv + vec2(0.0, texel.y)).y;
  float b = texture(velocity, uv - vec2(0.0, texel.y)).y;
  color = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);
}`

const PRESSURE = `${HEAD}
uniform sampler2D pressure;
uniform sampler2D divergence;
void main() {
  float l = texture(pressure, uv - vec2(texel.x, 0.0)).x;
  float r = texture(pressure, uv + vec2(texel.x, 0.0)).x;
  float t = texture(pressure, uv + vec2(0.0, texel.y)).x;
  float b = texture(pressure, uv - vec2(0.0, texel.y)).x;
  color = vec4((l + r + t + b - texture(divergence, uv).x) * 0.25, 0.0, 0.0, 1.0);
}`

const PROJECT = `${HEAD}
uniform sampler2D pressure;
uniform sampler2D velocity;
void main() {
  float l = texture(pressure, uv - vec2(texel.x, 0.0)).x;
  float r = texture(pressure, uv + vec2(texel.x, 0.0)).x;
  float t = texture(pressure, uv + vec2(0.0, texel.y)).x;
  float b = texture(pressure, uv - vec2(0.0, texel.y)).x;
  color = vec4(texture(velocity, uv).xy - vec2(r - l, t - b), 0.0, 1.0);
}`

/** Rows of the current. Its speeds are in cells a second. */
export const CURRENT_ROWS = 144
const PRESSURE_STEPS = 14
/** How much ink hangs in water nobody touches. */
const TRACE = 0.1

/** Ink in the water, and the current that carries it. */
export class Smoke {
  readonly gl: WebGL2RenderingContext
  readonly programs: readonly Program[]
  private stirring: Strips
  private inking: Strips
  shader: Record<
    | 'advect'
    | 'carry'
    | 'curl'
    | 'swirl'
    | 'divergence'
    | 'pressure'
    | 'project',
    Program
  >
  velocity: DoubleTarget | null = null
  pressures: DoubleTarget | null = null
  scratch: Target | null = null
  ink_: DoubleTarget | null = null
  size: [number, number] = [1, 1]

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.stirring = new Strips(gl, STIR)
    this.inking = new Strips(gl, INK)
    const full = (fragment: string) => new Program(gl, FULL_SCREEN, fragment)
    this.shader = {
      advect: full(ADVECT),
      carry: full(CARRY),
      curl: full(CURL),
      swirl: full(SWIRL),
      divergence: full(DIVERGENCE),
      pressure: full(PRESSURE),
      project: full(PROJECT),
    }
    this.programs = [
      ...Object.values(this.shader),
      this.stirring.program,
      this.inking.program,
    ]
  }

  get current() {
    return this.velocity?.read ?? null
  }

  get ink() {
    return this.ink_?.read ?? null
  }

  resize(width: number, height: number, rows: number) {
    this.drop()
    const { gl } = this
    const columns = (count: number) =>
      Math.max(1, Math.round((count * width) / height))
    const wide = columns(CURRENT_ROWS)
    this.size = [width, height]
    this.velocity = makeDouble(gl, wide, CURRENT_ROWS)
    this.pressures = makeDouble(gl, wide, CURRENT_ROWS)
    this.scratch = makeTarget(gl, wide, CURRENT_ROWS)
    this.ink_ = makeDouble(gl, columns(rows), rows)
  }

  /** Drags the water along with whatever moves in it, and leaves some ink. */
  stir(current: readonly Mark[], ink: readonly Mark[]) {
    const { velocity, ink_, size } = this
    if (!(velocity && ink_)) return
    this.stirring.draw({ size }, floatsOf(current), velocity.read)
    this.inking.draw({ size }, floatsOf(ink), ink_.read)
  }

  /** `leaving` 1 is the end of the page's top: the ink sinks and is gone. */
  step(seconds: number, clock: number, surface: Target, leaving: number) {
    const { gl, shader, velocity, pressures, scratch } = this
    if (!(velocity && pressures && scratch)) return
    const texel = texelOf(scratch)

    shader.curl.use({ velocity: velocity.read, texel })
    fill(gl, scratch)
    shader.swirl.use({
      velocity: velocity.read,
      curl: scratch,
      surface,
      texel,
      strength: 15,
      slide: 70,
      sink: 26 * leaving,
      dt: seconds,
    })
    fill(gl, velocity.write)
    velocity.swap()

    shader.divergence.use({ velocity: velocity.read, texel })
    fill(gl, scratch)
    for (let step = 0; step < PRESSURE_STEPS; step++) {
      shader.pressure.use({
        pressure: pressures.read,
        divergence: scratch,
        texel,
      })
      fill(gl, pressures.write)
      pressures.swap()
    }
    shader.project.use({
      pressure: pressures.read,
      velocity: velocity.read,
      texel,
    })
    fill(gl, velocity.write)
    velocity.swap()
    this.drift(seconds, clock, leaving)
  }

  /** Only carries what already moves. Enough for water at rest. */
  drift(seconds: number, clock: number, leaving: number) {
    const { gl, shader, velocity, ink_, size } = this
    if (!(velocity && ink_)) return
    const texel = texelOf(velocity.read)
    shader.advect.use({
      velocity: velocity.read,
      texel,
      dt: seconds,
      keep: Math.exp(-seconds * 1.05),
    })
    fill(gl, velocity.write)
    velocity.swap()

    shader.carry.use({
      velocity: velocity.read,
      ink: ink_.read,
      texel,
      size,
      keep: [Math.exp(-seconds * 0.62), Math.exp(-seconds * 1.6)],
      dt: seconds,
      clock,
      trace: TRACE * (1 - leaving),
    })
    fill(gl, ink_.write)
    ink_.swap()
  }

  drop() {
    const { gl, velocity, pressures, scratch, ink_ } = this
    for (const pair of [velocity, pressures, ink_]) {
      if (pair) dropDouble(gl, pair)
    }
    if (scratch) dropTarget(gl, scratch)
    this.velocity = null
    this.pressures = null
    this.scratch = null
    this.ink_ = null
  }
}
