'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import s from './koi.module.css'
import { noteProgress, skipProgress } from './page/loading-progress'

const STILL = '(prefers-reduced-motion: reduce), (forced-colors: active)'
/** After this long without word of a graphics card there is none. */
const PATIENCE_MS = 6000

const isStill = () => window.matchMedia(STILL).matches

/** Opens the pond on `canvas`. Returns how to close it, at any moment. */
function startPond(canvas: HTMLCanvasElement) {
  let close: (() => void) | undefined
  let isGone = false
  Promise.all([import('./page/open-pond'), document.fonts.ready])
    .then(async ([{ openPond }]) => {
      if (isGone) return
      close = await openPond(canvas)
      if (isGone) close()
    })
    .catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : 'unknown'
      console.warn(`[koi] the pond did not open: ${reason}`)
    })
    .finally(skipProgress)
  return () => {
    isGone = true
    close?.()
  }
}

/**
 * The koi that swims over the page, climbs the fall and becomes the dragon. It
 * waits until the gold lines report real graphics, so slow devices never
 * download it.
 */
export function Koi() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hasGraphics = useSyncExternalStore(onGraphics, getGraphics, () => false)

  useEffect(() => {
    document.fonts.ready.then(() => noteProgress('fonts'))
    if (isStill()) {
      skipProgress()
      return
    }
    if (hasGraphics && canvasRef.current) return startPond(canvasRef.current)
    const timer = window.setTimeout(skipProgress, PATIENCE_MS)
    return () => window.clearTimeout(timer)
  }, [hasGraphics])

  return hasGraphics ? (
    <div aria-hidden="true">
      <canvas ref={canvasRef} className={s.pond} />
    </div>
  ) : null
}
