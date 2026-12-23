import {
  type DoubleTarget,
  dropTarget,
  makeDouble,
  makeTarget,
  Program,
  type Target,
} from './gl'

/**
 * Stable fluids, after the simulation the old site used (Pavel Dobryakov's
 * WebGL-Fluid-Simulation, MIT). One texture carries smoke and heat.
 */

const FULL_SCREEN = `
out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const HEAD = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform vec2 texel;
`

const SPLAT = `${HEAD}
uniform sampler2D source;
uniform vec2 from;
uniform vec2 to;
uniform vec2 amount;
uniform float radius;
uniform float aspect;
void main() {
  vec2 stretch = vec2(aspect, 1.0);
  vec2 p = (uv - from) * stretch;
  vec2 path = (to - from) * stretch;
  float along = clamp(dot(p, path) / max(dot(path, path), 1e-6), 0.0, 1.0);
  vec2 away = p - path * along;
  float share = exp(-dot(away, away) / radius);
  color = vec4(texture(source, uv).xy + amount * share, 0.0, 1.0);
}`

const ADVECT = `${HEAD}
uniform sampler2D velocity;
uniform sampler2D source;
uniform float dt;
uniform vec2 keep;
void main() {
  vec2 back = uv - dt * texture(velocity, uv).xy * texel;
  color = vec4(texture(source, back).xy * keep, 0.0, 1.0);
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

const SWIRL = `${HEAD}
uniform sampler2D velocity;
uniform sampler2D curl;
uniform sampler2D smoke;
uniform float strength;
uniform float rise;
uniform float dt;
void main() {
  float l = texture(curl, uv - vec2(texel.x, 0.0)).x;
  float r = texture(curl, uv + vec2(texel.x, 0.0)).x;
  float t = texture(curl, uv + vec2(0.0, texel.y)).x;
  float b = texture(curl, uv - vec2(0.0, texel.y)).x;
  float c = texture(curl, uv).x;
  vec2 force = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  force = force / (length(force) + 1e-4) * strength * c * vec2(1.0, -1.0);
  force.y += rise * min(texture(smoke, uv).x, 1.0);
  color = vec4(clamp(texture(velocity, uv).xy + force * dt, -560.0, 560.0), 0.0, 1.0);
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

const SHOW = `${HEAD}
uniform sampler2D smoke;
uniform float seed;
uniform float mist;
uniform float fade;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
void main() {
  vec2 here = texture(smoke, uv).xy;
  vec2 step1 = texel * 2.5;
  float left = texture(smoke, uv - vec2(step1.x, 0.0)).x;
  float right = texture(smoke, uv + vec2(step1.x, 0.0)).x;
  float up = texture(smoke, uv + vec2(0.0, step1.y)).x;
  float down = texture(smoke, uv - vec2(0.0, step1.y)).x;
  float soft = (here.x * 2.0 + left + right + up + down) / 6.0;
  float body = 1.0 - exp(-soft * 0.85);
  float light = clamp(0.78 + 0.5 * ((down - up) * 0.7 + (left - right) * 0.45), 0.45, 1.25);
  float heat = clamp(here.y, 0.0, 1.0);
  vec3 ash = vec3(0.235, 0.18, 0.125);
  vec3 gold = vec3(0.60, 0.485, 0.335);
  vec3 ember = vec3(0.80, 0.60, 0.37);
  vec3 tone = mix(ash, gold, smoothstep(0.1, 1.0, body)) * light;
  tone = mix(tone, ember, heat * heat * 0.55);
  tone = mix(tone, vec3(0.56, 0.55, 0.52) * light * (0.55 + 0.45 * body), mist);
  float alpha = clamp(body * (0.7 + 0.2 * heat), 0.0, 0.86) * mix(1.0, 0.5, mist) * fade;
  alpha = max(alpha - grain(gl_FragCoord.xy) * 0.03, 0.0);
  color = vec4(tone * alpha, alpha);
}`

export interface Puff {
  fromX: number
  fromY: number
  toX: number
  toY: number
  vx: number
  vy: number
  smoke: number
  heat: number
  radius: number
}

const PRESSURE_STEPS = 14

export class Smoke {
  readonly gl: WebGL2RenderingContext
  readonly pressures: DoubleTarget
  readonly scratch: Target
  private splat: Program
  private advect: Program
  private curl: Program
  private swirl: Program
  private divergence: Program
  private pressure: Program
  private project: Program
  private show: Program

  private velocity: DoubleTarget
  dye: DoubleTarget
  private aspect: number

  constructor(
    gl: WebGL2RenderingContext,
    { aspect, detail }: { aspect: number; detail: number }
  ) {
    this.gl = gl
    this.aspect = aspect
    this.splat = new Program(gl, FULL_SCREEN, SPLAT)
    this.advect = new Program(gl, FULL_SCREEN, ADVECT)
    this.curl = new Program(gl, FULL_SCREEN, CURL)
    this.swirl = new Program(gl, FULL_SCREEN, SWIRL)
    this.divergence = new Program(gl, FULL_SCREEN, DIVERGENCE)
    this.pressure = new Program(gl, FULL_SCREEN, PRESSURE)
    this.project = new Program(gl, FULL_SCREEN, PROJECT)
    this.show = new Program(gl, FULL_SCREEN, SHOW)

    const wide = (height: number) => Math.round(height * aspect)
    this.velocity = makeDouble(gl, wide(144), 144)
    this.pressures = makeDouble(gl, wide(144), 144)
    this.scratch = makeTarget(gl, wide(144), 144)
    this.dye = makeDouble(gl, wide(detail), detail)
  }

  private draw(target: Target | null) {
    const { gl } = this
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame)
      gl.viewport(0, 0, target.width, target.height)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private texel({ width, height }: Target) {
    return [1 / width, 1 / height]
  }

  add(puff: Puff) {
    const shared = {
      from: [puff.fromX, puff.fromY],
      to: [puff.toX, puff.toY],
      aspect: this.aspect,
    }
    this.splat.use({
      source: this.velocity.read,
      ...shared,
      amount: [puff.vx, puff.vy],
      radius: puff.radius * 1.6,
    })
    this.draw(this.velocity.write)
    this.velocity.swap()

    this.splat.use({
      source: this.dye.read,
      ...shared,
      amount: [puff.smoke, puff.heat],
      radius: puff.radius,
    })
    this.draw(this.dye.write)
    this.dye.swap()
  }

  /** `leaving` 0 is smoke that rises. Toward 1 it sinks, slows and thins. */
  step(elapsed: number, leaving = 0) {
    const dt = Math.min(elapsed, 34) / 1000
    const pace = dt * 60
    const { velocity, pressures, scratch, dye } = this
    const texel = this.texel(scratch)

    this.curl.use({ velocity: velocity.read, texel })
    this.draw(scratch)
    this.swirl.use({
      velocity: velocity.read,
      curl: scratch,
      smoke: dye.read,
      texel,
      strength: 26,
      rise: 34 - 92 * leaving,
      dt,
    })
    this.draw(velocity.write)
    velocity.swap()

    this.divergence.use({ velocity: velocity.read, texel })
    this.draw(scratch)
    for (let step = 0; step < PRESSURE_STEPS; step++) {
      this.pressure.use({
        pressure: pressures.read,
        divergence: scratch,
        texel,
      })
      this.draw(pressures.write)
      pressures.swap()
    }
    this.project.use({
      pressure: pressures.read,
      velocity: velocity.read,
      texel,
    })
    this.draw(velocity.write)
    velocity.swap()

    const slow = (0.988 - 0.05 * leaving) ** pace
    this.advect.use({
      velocity: velocity.read,
      source: velocity.read,
      texel,
      dt,
      keep: [slow, slow],
    })
    this.draw(velocity.write)
    velocity.swap()

    this.advect.use({
      velocity: velocity.read,
      source: dye.read,
      texel,
      dt,
      keep: [0.9915 ** pace, 0.955 ** pace],
    })
    this.draw(dye.write)
    dye.swap()
  }

  /** Draws on whatever framebuffer the caller bound. */
  paint({ mist = 0, fade = 1 } = {}) {
    this.show.use({
      smoke: this.dye.read,
      texel: this.texel(this.dye.read),
      seed: Math.random(),
      mist,
      fade,
    })
    this.draw(null)
  }

  drop() {
    const { gl, velocity, pressures, scratch, dye } = this
    for (const pair of [velocity, pressures, dye]) {
      dropTarget(gl, pair.read)
      dropTarget(gl, pair.write)
    }
    dropTarget(gl, scratch)
  }
}
