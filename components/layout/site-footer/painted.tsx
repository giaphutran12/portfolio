'use client'

import { useEffect, useRef } from 'react'
import { prefersStillness } from '@/lib/climb-start'
import { everyFrame, fitCanvas, onResize } from './canvas'
import type { Painter } from './gl'
import { tonesOf } from './tones'

interface Painting {
  className: string | undefined
  painterOn: (canvas: HTMLCanvasElement) => Painter | null
  sharpest: number
  hasCalm?: boolean
}

function keepPainting(
  canvas: HTMLCanvasElement,
  painter: Painter,
  holder: HTMLElement,
  picture: Element,
  sharpest: number,
  isCalm: boolean
): () => void {
  let isEmpty = true
  const isMoving = () => !isCalm && picture.closest('[data-seen]') !== null
  const stopFitting = onResize(holder, () => {
    if (fitCanvas(canvas, holder, sharpest)) isEmpty = true
  })
  const stopClock = everyFrame((seconds) => {
    if (!(isEmpty || isMoving())) return
    if (painter.draw(isCalm ? 0 : seconds, tonesOf(picture))) isEmpty = false
  })
  return () => {
    stopClock()
    stopFitting()
    canvas.remove()
  }
}

function paintIn(
  holder: HTMLElement,
  picture: Element,
  painterOn: Painting['painterOn'],
  sharpest: number,
  isCalm: boolean
): (() => void) | undefined {
  const canvas = document.createElement('canvas')
  const painter = painterOn(canvas)
  if (!painter) {
    console.info('footer: no WebGL here, the drawing stays still')
    holder.dataset.still = 'true'
    return undefined
  }
  holder.append(canvas)
  const stop = keepPainting(canvas, painter, holder, picture, sharpest, isCalm)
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

export function Painted(painting: Painting) {
  const { className, painterOn, sharpest, hasCalm } = painting
  const holderRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const holder = holderRef.current
    const picture = holder?.closest('[data-scene]')
    const isCalm = prefersStillness()
    if (!(holder && picture) || (isCalm && !hasCalm)) return
    return paintIn(holder, picture, painterOn, sharpest, isCalm)
  }, [painterOn, sharpest, hasCalm])

  return <div ref={holderRef} className={className} />
}
