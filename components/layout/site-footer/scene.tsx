'use client'

import cn from 'clsx'
import { useEffect, useRef, useState } from 'react'
import churches from './churches.module.css'
import layers from './layers.module.css'
import s from './scene.module.css'
import type { Walk } from './walk'

const ALT =
  'An engraving: a king in a silver mask rides a white horse and carries a golden cross. On the hills stand, left to right, the Savior on Spilled Blood, the Church of the Holy Sepulchre, Holy Eucharist Cathedral in New Westminster, Notre-Dame Basilica and Saint Joseph’s Oratory in Montreal, and Saint Peter’s Basilica.'

/** Back to front. */
const LAYERS = [
  { name: 'rays', place: layers.rays, motion: s.burst },
  {
    name: 'savior',
    place: cn(churches.church, churches.savior),
    motion: s.far,
  },
  { name: 'peter', place: cn(churches.church, churches.peter), motion: s.far },
  {
    name: 'sepulchre',
    place: cn(churches.church, churches.sepulchre),
    motion: s.far,
  },
  {
    name: 'oratory',
    place: cn(churches.church, churches.oratory),
    motion: s.far,
  },
  { name: 'hills', place: layers.hills, motion: s.far },
  {
    name: 'eucharist',
    place: cn(churches.church, churches.eucharist),
    motion: s.far,
  },
  {
    name: 'montreal',
    place: cn(churches.church, churches.montreal),
    motion: s.far,
  },
  { name: 'land', place: layers.land },
  { name: 'streaks', place: layers.streaks, motion: s.burst },
  { name: 'king', place: cn(layers.king, s.king) },
] as const

/** The pictures load once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'
const STILL = '(prefers-reduced-motion: reduce)'

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [isLit, setIsLit] = useState(false)
  const [isWalking, setIsWalking] = useState(false)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const loader = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setIsNear(true)
        loader.disconnect()
      },
      { rootMargin: LOAD_AHEAD }
    )
    const lighter = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setIsLit(true)
        lighter.disconnect()
      },
      { threshold: 0.36 }
    )
    loader.observe(stage)
    lighter.observe(stage)
    return () => {
      loader.disconnect()
      lighter.disconnect()
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!(isNear && canvas) || window.matchMedia(STILL).matches) return
    let walk: Walk | undefined
    let isGone = false
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) walk?.play()
      else walk?.rest()
    })
    import('./walk')
      .then(({ openWalk }) => openWalk(canvas, () => setIsWalking(false)))
      .then((opened) => {
        if (isGone) {
          opened.close()
          return
        }
        walk = opened
        watcher.observe(canvas)
        setIsWalking(true)
      })
      .catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : 'unknown'
        console.warn(`[footer] the king stands still: ${reason}`)
      })
    return () => {
      isGone = true
      watcher.disconnect()
      walk?.close()
    }
  }, [isNear])

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={ALT}
      data-loads-pictures={isNear || undefined}
      data-walks={isWalking || undefined}
      className={cn(layers.stage, s.stage, isLit && s.isLit)}
    >
      {LAYERS.map((layer) => (
        <div
          key={layer.name}
          className={cn(
            layer.place,
            s.layer,
            'motion' in layer && layer.motion
          )}
        />
      ))}
      <canvas ref={canvasRef} className={s.walk} />
    </div>
  )
}
