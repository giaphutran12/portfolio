'use client'

import { useEffect, useRef, useState } from 'react'
import s from './scene.module.css'

const ALT =
  'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, raises his open hand from the saddle. His knights and their banners stand behind him. Far off on its hill, Jerusalem catches the last light.'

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
    />
  )
}
