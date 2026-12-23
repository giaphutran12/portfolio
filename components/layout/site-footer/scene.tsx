'use client'

import { useEffect, useRef, useState } from 'react'
import s from './scene.module.css'

const ALT =
  'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, thinks over a game of chess by the light of an oil lamp. The chair across from him is empty.'

/** The picture loads once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)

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
    loader.observe(stage)
    return () => loader.disconnect()
  }, [])

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={ALT}
      data-loads-pictures={isNear || undefined}
      className={s.stage}
    >
      <div className={s.picture}>
        <div className={s.glow} />
        <div className={s.flame} />
      </div>
    </div>
  )
}
