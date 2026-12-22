import { makeTarget, Program } from './gl'

const SIDE = 512
const ROUNDS = 2
const SLOWEST_ALLOWED_MS = 14

const VERTEX = `
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
uniform float seed;
out vec4 color;
void main() {
  vec2 p = gl_FragCoord.xy * 0.01 + seed;
  for (int i = 0; i < 24; i++) p = sin(p.yx * 1.3 + vec2(0.7, 1.9)) + p * 0.5;
  color = vec4(p, 0.0, 1.0);
}`

/**
 * Milliseconds for a small fixed drawing job. Graphics card names lie, and a
 * pretend card would freeze the whole page, so the card has to prove itself.
 */
export function timeGraphics(gl: WebGL2RenderingContext): number {
  const target = makeTarget(gl, SIDE, SIDE)
  const program = new Program(gl, VERTEX, FRAGMENT)
  const pixel = new Float32Array(4)
  const draw = (seed: number) => {
    program.use({ seed })
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame)
    gl.viewport(0, 0, SIDE, SIDE)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel)
  }

  draw(0)
  const startedAt = performance.now()
  for (let round = 1; round <= ROUNDS; round++) draw(round)
  return performance.now() - startedAt
}

export function isFastEnough(milliseconds: number): boolean {
  return milliseconds <= SLOWEST_ALLOWED_MS
}
