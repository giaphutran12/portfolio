'use client'

import cn from 'clsx'
import { useEffect, useRef, useState } from 'react'
import churches from './churches.module.css'
import layers from './layers.module.css'
import s from './scene.module.css'
import type { Walk } from './walk'

const ALT =
  'An engraving: a king in a silver mask rides a white horse and carries a golden cross. On the hills stand, left to right, the Savior on Spilled Blood, the Church of the Holy Sepulchre, Holy Eucharist Cathedral in New Westminster, Notre-Dame Basilica and Saint Joseph’s Oratory in Montreal, and Saint Peter’s Basilica.'

const church = (name: string) => cn(churches.church, churches[name])

/** Back to front. The far ones move as one sheet, which costs one layer. */
const FAR = [
  church('savior'),
  church('peter'),
  church('sepulchre'),
  church('oratory'),
  layers.hills,
  church('eucharist'),
  church('montreal'),
]
const NEAR = [layers.land, cn(layers.streaks, s.burst), cn(layers.king, s.king)]

/** The pictures load once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'
const LIT_FROM = 0.36
/** The far sheet has arrived. An idle scroll animation still costs frames. */
const SETTLED_FROM = 0.99
const STILL = '(prefers-reduced-motion: reduce)'

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [isLit, setIsLit] = useState(false)
  const [isSettled, setIsSettled] = useState(false)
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
    const watcher = new IntersectionObserver(
      ([entry]) => {
        const share = entry?.intersectionRatio ?? 0
        if (share >= LIT_FROM) setIsLit(true)
        setIsSettled(share >= SETTLED_FROM)
      },
      { threshold: [LIT_FROM, SETTLED_FROM] }
    )
    loader.observe(stage)
    watcher.observe(stage)
    return () => {
      loader.disconnect()
      watcher.disconnect()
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
      <div className={cn(layers.rays, s.layer, s.burst)} />
      <div className={cn(s.far, isSettled && s.isSettled)}>
        {FAR.map((place) => (
          <div key={place} className={cn(place, s.layer)} />
        ))}
      </div>
      {NEAR.map((place) => (
        <div key={place} className={cn(place, s.layer)} />
      ))}
      <canvas ref={canvasRef} className={s.walk} />
    </div>
  )
}
