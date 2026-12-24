import type { Point } from '@/components/effects/koi/shared/numbers'

/** The koi of the loading screen, as `ring.ts` of the opening tells it. */
export interface LoaderKoi {
  /** From the nose to the root of the tail, in pixels of the window. */
  spine: readonly Point[]
  /** Pixels a second. */
  speed: number
  /** The pond is here, so it stays in the window and is handed over. */
  isAwaited: boolean
}

declare global {
  interface Window {
    loaderKoi?: LoaderKoi
  }
}

/** The koi of the loading screen while it is there. It hears of the pond. */
export function awaitLoaderKoi(): LoaderKoi | null {
  const { loaderKoi } = window
  if (!loaderKoi) return null
  loaderKoi.isAwaited = true
  return loaderKoi
}
