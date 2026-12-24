'use client'

import { useEffect, useRef } from 'react'
import { everyFrame, keepFitted } from './canvas'
import type { Painter } from './gl'
import { prefersStillness } from './screen'
import { tonesOf } from './tones'

interface Painting {
  painterOn: (canvas: HTMLCanvasElement) => Painter | null
  sharpest: number
  /** With reduced motion there is one calm picture instead of none. */
  hasCalm: boolean
}

/** Paints in the holder until what it returns is called. */
function paintIn(
  holder: HTMLElement,
  picture: Element,
  { painterOn, sharpest, hasCalm }: Painting
): (() => void) | undefined {
  const isCalm = prefersStillness()
  if (isCalm && !hasCalm) return undefined
  /** A new canvas each time: one that was let go cannot be drawn on again. */
  const canvas = document.createElement('canvas')
  const painter = painterOn(canvas)
  if (!painter) {
    console.info('footer: no WebGL here, the drawing stays still')
    holder.dataset.still = 'true'
    return undefined
  }
  holder.append(canvas)

  /** A canvas that changes its size is empty, also while nobody looks. */
  let isEmpty = true
  const isMoving = () => !isCalm && picture.closest('[data-seen]') !== null
  const stopFitting = keepFitted([canvas], holder, { sharpest }, () => {
    isEmpty = true
  })
  const stopClock = everyFrame((seconds) => {
    if (!(isEmpty || isMoving())) return
    if (painter.draw(isCalm ? 0 : seconds, tonesOf(picture))) isEmpty = false
  })
  const stop = () => {
    stopClock()
    stopFitting()
    canvas.remove()
  }
  const giveUp = () => {
    console.warn('footer: WebGL is gone, the drawing stands still')
    stop()
    holder.dataset.still = 'true'
  }
  canvas.addEventListener('webglcontextlost', giveUp)
  return () => {
    canvas.removeEventListener('webglcontextlost', giveUp)
    stop()
    painter.end()
    delete holder.dataset.still
  }
}

/**
 * Draws on a canvas that lies on a picture, whatever the size of that, and only
 * while somebody looks. Without WebGL the holder is marked as still.
 */
export function Painted({
  className,
  painterOn,
  sharpest = 2,
  hasCalm = false,
}: Pick<Painting, 'painterOn'> &
  Partial<Painting> & { className: string | undefined }) {
  const holderRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const holder = holderRef.current
    const picture = holder?.closest('[data-scene]')
    if (!(holder && picture)) return
    return paintIn(holder, picture, { painterOn, sharpest, hasCalm })
  }, [painterOn, sharpest, hasCalm])

  return <div ref={holderRef} className={className} />
}
