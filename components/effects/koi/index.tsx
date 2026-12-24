'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import s from './koi.module.css'
import { noteProgress, skipProgress } from './page/loading-progress'

const STILL = '(prefers-reduced-motion: reduce), (forced-colors: active)'
/** After this long without word of a graphics card there is none. */
const PATIENCE_MS = 6000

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
    if (hasGraphics) return
    if (window.matchMedia(STILL).matches) {
      skipProgress()
      return
    }
    const timer = window.setTimeout(skipProgress, PATIENCE_MS)
    return () => window.clearTimeout(timer)
  }, [hasGraphics])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!(hasGraphics && canvas)) return
    if (window.matchMedia(STILL).matches) {
      skipProgress()
      return
    }
    let close: (() => void) | undefined
    let isGone = false

    Promise.all([import('./page/open-pond'), document.fonts.ready])
      .then(async ([{ openPond }]) => {
        if (isGone) return
        const closePond = await openPond(canvas)
        if (isGone) closePond()
        else close = closePond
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
  }, [hasGraphics])

  return hasGraphics ? (
    <div aria-hidden="true">
      <canvas ref={canvasRef} className={s.pond} />
    </div>
  ) : null
}
