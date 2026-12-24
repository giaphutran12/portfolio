import { fill, fullScreen, makeTarget, type Program } from './gl'

const SIDE = 512
const ROUNDS = 2
const LOOK_AGAIN_MS = 8
const SLOWEST_ALLOWED_MS = 14
const TRIES = 5
const TRY_AGAIN_MS = 150
/** Past this it is no card at all, but a program that pretends to be one. */
const HOPELESS_MS = 120

const HARD_WORK = `
uniform float seed;
void main() {
  vec2 p = gl_FragCoord.xy * 0.01 + seed;
  for (int i = 0; i < 24; i++) p = sin(p.yx * 1.3 + vec2(0.7, 1.9)) + p * 0.5;
  color = vec4(p, 0.0, 1.0);
}`

/** Resolves once the programs are compiled. Rejects if one is broken. */
export async function whenReady(programs: readonly Program[]): Promise<void> {
  while (!programs.map((program) => program.isReady()).every(Boolean)) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS))
  }
}

/**
 * Milliseconds for a small fixed drawing job. Graphics card names lie, and a
 * pretend card would freeze the whole page, so the card has to prove itself.
 */
export async function timeGraphics(
  gl: WebGL2RenderingContext
): Promise<number> {
  const target = makeTarget(gl, SIDE, SIDE, 'four')
  const program = fullScreen(gl, HARD_WORK)
  await whenReady([program])
  const pixel = new Float32Array(4)
  const draw = (seed: number) => {
    program.use({ seed })
    fill(gl, target)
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

/**
 * The best of a few tries. A quick card can be busy with something else while
 * the page loads, and one bad moment must not decide for the whole visit. One
 * that is far too slow is not asked again: that would hold up the page.
 */
export async function bestOf(
  time: () => Promise<number>,
  wait: (ms: number) => Promise<unknown> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms))
): Promise<number> {
  let best = await time()
  for (let i = 1; i < TRIES; i++) {
    if (isFastEnough(best) || best > HOPELESS_MS) return best
    await wait(TRY_AGAIN_MS * i)
    best = Math.min(best, await time())
  }
  return best
}
