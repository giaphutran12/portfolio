/**
 * How far the pond is with loading, 0 to 1: the code, the shapes, the shaders
 * on the graphics card and the fonts. A loading screen can listen.
 */
const SHARES = {
  code: 0.15,
  shapes: 0.25,
  shaders: 0.45,
  fonts: 0.1,
  picture: 0.05,
} as const

export type Part = keyof typeof SHARES
type Listener = (progress: number) => void

const done: Record<Part, number> = {
  code: 0,
  shapes: 0,
  shaders: 0,
  fonts: 0,
  picture: 0,
}
const listeners = new Set<Listener>()
let told = 0

export function koiProgress(): number {
  const sum = (Object.keys(SHARES) as Part[]).reduce(
    (total, part) => total + SHARES[part] * done[part],
    0
  )
  return Math.min(1, Math.round(sum * 1000) / 1000)
}

/** Only ever goes up, so a loading bar never runs back. */
export function noteProgress(part: Part, share = 1) {
  done[part] = Math.max(done[part], Math.min(1, share))
  const now = koiProgress()
  if (now <= told) return
  told = now
  for (const listener of listeners) listener(now)
}

/** There will be no pond here, so nobody should wait for it. */
export function skipProgress() {
  for (const part of Object.keys(SHARES) as Part[]) noteProgress(part)
}

/** Calls at once with the present value, then on every change. */
export function onKoiProgress(listener: Listener): () => void {
  listeners.add(listener)
  listener(koiProgress())
  return () => void listeners.delete(listener)
}
