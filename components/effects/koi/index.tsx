'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import s from './koi.module.css'
import { Switcher } from './switcher'

/** Set NEXT_PUBLIC_POND_COMPARE=yes to compare the three finishes. */
const CAN_COMPARE = process.env.NEXT_PUBLIC_POND_COMPARE === 'yes'

const STILL = '(prefers-reduced-motion: reduce), (forced-colors: active)'

/**
 * Koi that swim over the page and bend its words. It waits until the gold
 * lines report real graphics, so slow devices never download it.
 */
export function Koi() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hasGraphics = useSyncExternalStore(onGraphics, getGraphics, () => false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!(hasGraphics && canvas) || window.matchMedia(STILL).matches) return
    let close: (() => void) | undefined
    let isGone = false

    Promise.all([import('./run'), document.fonts.ready])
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
    return () => {
      isGone = true
      close?.()
    }
  }, [hasGraphics])

  return hasGraphics ? (
    <>
      <div aria-hidden="true">
        <canvas ref={canvasRef} className={s.pond} />
      </div>
      {CAN_COMPARE && <Switcher />}
    </>
  ) : null
}
