import { floatsOf, INK, type Mark, STIR } from './brush'
import { DoubleTarget, fullScreen, type Program, type Size, Target } from './gl'
import { leftAfter } from './numbers'
import { Strips } from './strips'

const ADVECT = `
uniform sampler2D velocity;
uniform float dt;
uniform float keep;
void main() {
  vec2 back = uv - dt * texture(velocity, uv).xy * texel;
  color = vec4(texture(velocity, back).xy * keep, 0.0, 1.0);
}`

const CARRY = `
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

const CURL = `
uniform sampler2D velocity;
void main() {
  Near n = near(velocity);
  color = vec4(0.5 * (n.right.y - n.left.y - n.above.x + n.below.x), 0.0, 0.0, 1.0);
}`

const SWIRL_SHADER = `
uniform sampler2D velocity;
uniform sampler2D curl;
uniform sampler2D surface;
uniform float strength;
uniform float slide;
uniform float sink;
uniform float dt;
void main() {
  Near n = near(curl);
  float c = texture(curl, uv).x;
  vec2 force = 0.5 * vec2(abs(n.above.x) - abs(n.below.x), abs(n.right.x) - abs(n.left.x));
  force = force / (length(force) + 1e-4) * strength * c * vec2(1.0, -1.0);
  force -= slide * texture(surface, uv).xy;
  force.y -= sink;
  color = vec4(clamp(texture(velocity, uv).xy + force * dt, -320.0, 320.0), 0.0, 1.0);
}`

const DIVERGENCE = `
uniform sampler2D velocity;
void main() {
  Near n = near(velocity);
  color = vec4(0.5 * (n.right.x - n.left.x + n.above.y - n.below.y), 0.0, 0.0, 1.0);
}`

const PRESSURE = `
uniform sampler2D pressure;
uniform sampler2D divergence;
void main() {
  Near n = near(pressure);
  float around = n.left.x + n.right.x + n.above.x + n.below.x;
  color = vec4((around - texture(divergence, uv).x) * 0.25, 0.0, 0.0, 1.0);
}`

const PROJECT = `
uniform sampler2D pressure;
uniform sampler2D velocity;
void main() {
  Near n = near(pressure);
  vec2 slope = vec2(n.right.x - n.left.x, n.above.x - n.below.x);
  color = vec4(texture(velocity, uv).xy - slope, 0.0, 1.0);
}`

export const CURRENT_ROWS = 144
const PRESSURE_STEPS = 14
const SWIRL = 15
const SLIDE = 70
const SINK = 26
const CURRENT_LIFE_SECONDS = 1 / 1.05
const INK_LIFE_SECONDS = 1 / 0.62
const WARMTH_LIFE_SECONDS = 1 / 1.6
const TRACE = 0.1

function makeTanks(gl: WebGL2RenderingContext, size: Size, inkRows: number) {
  const [width, height] = size
  const grid = (rows: number): Size => [
    Math.max(1, Math.round((rows * width) / height)),
    rows,
  ]
  return {
    velocity: new DoubleTarget(gl, grid(CURRENT_ROWS)),
    pressure: new DoubleTarget(gl, grid(CURRENT_ROWS)),
    scratch: new Target(gl, grid(CURRENT_ROWS)),
    ink: new DoubleTarget(gl, grid(inkRows)),
  }
}

const makeShaders = (gl: WebGL2RenderingContext) => ({
  advect: fullScreen(gl, ADVECT),
  carry: fullScreen(gl, CARRY),
  curl: fullScreen(gl, CURL),
  swirl: fullScreen(gl, SWIRL_SHADER),
  divergence: fullScreen(gl, DIVERGENCE),
  pressure: fullScreen(gl, PRESSURE),
  project: fullScreen(gl, PROJECT),
})

export class Smoke {
  readonly programs: readonly Program[]
  private gl: WebGL2RenderingContext
  private stirring: Strips
  private inking: Strips
  private shaders: ReturnType<typeof makeShaders>
  private tanks: ReturnType<typeof makeTanks>
  private size: Size

  constructor(gl: WebGL2RenderingContext, size: Size, inkRows: number) {
    this.gl = gl
    this.stirring = new Strips(gl, STIR)
    this.inking = new Strips(gl, INK)
    this.shaders = makeShaders(gl)
    this.programs = [
      this.stirring.program,
      this.inking.program,
      ...Object.values(this.shaders),
    ]
    this.size = size
    this.tanks = makeTanks(gl, size, inkRows)
  }

  get current(): Target {
    return this.tanks.velocity.read
  }

  get ink(): Target {
    return this.tanks.ink.read
  }

  refill(size: Size, inkRows: number) {
    for (const tank of Object.values(this.tanks)) tank.free()
    this.size = size
    this.tanks = makeTanks(this.gl, size, inkRows)
  }

  stir(current: readonly Mark[], ink: readonly Mark[]) {
    const { size } = this
    this.stirring.draw({ size }, floatsOf(current), this.current)
    this.inking.draw({ size }, floatsOf(ink), this.ink)
  }

  step(seconds: number, clock: number, surface: Target, leaving: number) {
    this.swirl(seconds, surface, leaving)
    this.pressOutGaps()
    this.drift(seconds, clock, leaving)
  }

  drift(seconds: number, clock: number, leaving: number) {
    this.carryCurrent(seconds)
    this.carryInk(seconds, clock, leaving)
  }

  private swirl(seconds: number, surface: Target, leaving: number) {
    const { velocity, scratch } = this.tanks
    const { texel } = scratch
    const forces = { strength: SWIRL, slide: SLIDE, sink: SINK * leaving }
    this.shaders.curl.fill({ velocity, texel }, scratch)
    this.shaders.swirl.advance(
      { ...forces, velocity, curl: scratch, surface, texel, dt: seconds },
      velocity
    )
  }

  private pressOutGaps() {
    const { velocity, pressure, scratch } = this.tanks
    const { texel } = scratch
    const pass = { pressure, divergence: scratch, texel }
    this.shaders.divergence.fill({ velocity, texel }, scratch)
    for (let step = 0; step < PRESSURE_STEPS; step++) {
      this.shaders.pressure.advance(pass, pressure)
    }
    this.shaders.project.advance({ pressure, velocity, texel }, velocity)
  }

  private carryCurrent(seconds: number) {
    const { velocity, scratch } = this.tanks
    const { texel } = scratch
    const keep = leftAfter(seconds, CURRENT_LIFE_SECONDS)
    this.shaders.advect.advance(
      { velocity, texel, dt: seconds, keep },
      velocity
    )
  }

  private carryInk(seconds: number, clock: number, leaving: number) {
    const { velocity, ink, scratch } = this.tanks
    const { texel } = scratch
    const trace = TRACE * (1 - leaving)
    const keep = [INK_LIFE_SECONDS, WARMTH_LIFE_SECONDS].map((life) =>
      leftAfter(seconds, life)
    )
    this.shaders.carry.advance(
      {
        velocity,
        ink,
        texel,
        size: this.size,
        keep,
        dt: seconds,
        clock,
        trace,
      },
      ink
    )
  }
}
