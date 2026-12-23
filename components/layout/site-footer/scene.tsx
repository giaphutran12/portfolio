'use client'

import cn from 'clsx'
import { useEffect, useRef, useState } from 'react'
import layers from './layers.module.css'
import s from './scene.module.css'

const ALT =
  'An engraving: a king in a silver mask rides a white horse and carries a golden cross, between the Church of the Savior on Spilled Blood and Saint Peter’s Basilica.'

/** Back to front. */
const LAYERS = [
  { name: 'rays', motion: s.burst },
  { name: 'hills', motion: s.far },
  { name: 'left', motion: s.far },
  { name: 'right', motion: s.far },
  { name: 'land' },
  { name: 'streaks', motion: s.burst },
  { name: 'king' },
] as const

/** The pictures load once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [isLit, setIsLit] = useState(false)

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

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={ALT}
      data-loads-pictures={isNear || undefined}
      className={cn(layers.stage, s.stage, isLit && s.isLit)}
    >
      {LAYERS.map((layer) => (
        <div
          key={layer.name}
          className={cn(
            layers[layer.name],
            s.layer,
            'motion' in layer && layer.motion
          )}
        />
      ))}
    </div>
  )
}
