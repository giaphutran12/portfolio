import { fullScreen, type Program, Target } from './gl'

const SIDE = 512
const ROUNDS = 2
const LOOK_AGAIN_MS = 8
const SLOWEST_ALLOWED_MS = 14
const TRIES = 5
const TRY_AGAIN_MS = 150
const HOPELESS_MS = 120

const HARD_WORK = `
uniform float seed;
void main() {
  vec2 p = gl_FragCoord.xy * 0.01 + seed;
  for (int i = 0; i < 24; i++) p = sin(p.yx * 1.3 + vec2(0.7, 1.9)) + p * 0.5;
  color = vec4(p, 0.0, 1.0);
}`

export async function whenReady(programs: readonly Program[]): Promise<void> {
  while (!programs.map((program) => program.isReady()).every(Boolean)) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS))
  }
}

export async function timeGraphics(gl: WebGL2RenderingContext) {
  const target = new Target(gl, [SIDE, SIDE], 'four')
  const program = fullScreen(gl, HARD_WORK)
  await whenReady([program])
  const pixel = new Float32Array(4)
  const draw = (seed: number) => {
    program.fill({ seed }, target)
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
