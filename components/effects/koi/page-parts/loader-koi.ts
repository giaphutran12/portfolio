import type { Point } from '@/components/effects/koi/shared/numbers'

export interface LoaderKoi {
  spine: readonly Point[]
  speed: number
  isAwaited: boolean
}

declare global {
  interface Window {
    loaderKoi?: LoaderKoi
  }
}

export function awaitLoaderKoi(): LoaderKoi | null {
  const { loaderKoi } = window
  if (!loaderKoi) return null
  loaderKoi.isAwaited = true
  return loaderKoi
}
