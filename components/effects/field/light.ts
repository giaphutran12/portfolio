import { FULL_SCREEN, fill, Program, type Target } from './gl'

/**
 * The brightest any channel of the background may get, 0 to 1. Cream words keep
 * a contrast of 4.5 to 1 over it.
 */
export const BRIGHTEST = 0.34

/**
 * The thin wet lines on a ripple may be brighter. They are two pixels wide and
 * pass, and the large name keeps 3 to 1 over them.
 */
export const LINE = 0.5

/** Pixels below the navigation bar where the ink begins, and where it is full. */
const CLEAR = 24
const FULL = 190

/** Between grid points the slope is rounded, or highlights would show squares. */
const SMOOTH = `
vec4 smoothly(sampler2D from, vec2 uv, vec2 cells) {
  vec2 p = uv * cells - 0.5;
  vec2 f = fract(p);
  p -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 low = (p - 0.5 + w1 / a) / cells, high = (p + 1.5 + w3 / b) / cells;
  return (texture(from, low) * a.x + texture(from, vec2(high.x, low.y)) * b.x) * a.y
    + (texture(from, vec2(low.x, high.y)) * a.x + texture(from, high) * b.x) * b.y;
}`

/** Water and the ink in it, as one thing: the same slope bends and lights both. */
const SHOW = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform sampler2D surface;
uniform sampler2D ink;
uniform vec2 size;
uniform vec2 cells;
uniform float bar;
uniform float water;
uniform float smoke;
${SMOOTH}
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec4 skin = smoothly(surface, uv, cells);
  vec2 slope = skin.xy;
  float down = (1.0 - uv.y) * size.y;
  float open = smoothstep(bar + ${CLEAR}.0, bar + ${FULL}.0, down);

  float facing = dot(slope, vec2(0.46, -0.89));
  float lit = max(facing - 0.022, 0.0);
  float shade = max(-facing, 0.0);
  float sheen = lit / (lit + 0.13);
  float steep = length(slope);
  float line = exp(-pow((facing - 0.075) / 0.013, 2.0)) * 0.55;
  line += exp(-pow((facing - 0.19) / 0.03, 2.0));
  line += exp(-pow((facing + 0.12) / 0.016, 2.0)) * 0.35;
  line *= smoothstep(0.05, 0.12, steep) * mix(0.4, 1.0, open);
  float gather = clamp(skin.z * 3.0, -0.5, 1.0);

  vec3 cream = vec3(0.95, 0.85, 0.69), gold = vec3(0.784, 0.663, 0.494);
  vec3 seen = gold * sheen * 0.30;
  seen += gold * (shade / (shade + 0.2)) * 0.12;
  seen += cream * skin.w * 0.22;

  vec2 under = uv + slope * 30.0 / size;
  vec2 dye = texture(ink, under).xy;
  float body = 1.0 - exp(-dye.x * 1.15);
  vec3 tint = mix(vec3(0.30, 0.24, 0.17), vec3(0.62, 0.50, 0.35), clamp(body * 0.8 + dye.y, 0.0, 1.0));
  float glow = clamp(0.8 + 1.6 * facing + 0.5 * gather, 0.35, 1.5);
  seen = seen * water * mix(0.4, 1.0, open) + tint * body * glow * smoke * 0.55 * open;

  float most = max(max(seen.r, max(seen.g, seen.b)), 1e-4);
  seen *= ${BRIGHTEST} * (1.0 - exp(-most / ${BRIGHTEST})) / most;
  seen = mix(seen, cream * ${LINE}, clamp(line, 0.0, 1.0) * water);
  seen = max(seen + (noise(gl_FragCoord.xy) - 0.5) / 255.0, 0.0);
  color = vec4(seen, max(seen.r, max(seen.g, seen.b)));
}`

export interface Scene {
  surface: Target
  ink: Target
  size: [number, number]
  /** Height of the navigation bar in pixels. No ink behind it. */
  bar: number
  water: number
  smoke: number
}

/** Draws the pond on whatever framebuffer is bound. */
export class Light {
  readonly program: Program

  constructor(gl: WebGL2RenderingContext) {
    this.program = new Program(gl, FULL_SCREEN, SHOW)
  }

  paint({ surface, ...scene }: Scene) {
    const cells = [surface.width, surface.height]
    this.program.use({ surface, cells, ...scene })
    fill(this.program.gl, null)
  }
}
