'use client'

import cn from 'clsx'
import { useEffect, useRef, useState } from 'react'
import layers from './layers.module.css'
import s from './scene.module.css'

const ALT =
  'A masked king on horseback carries a golden cross through the desert, between a domed church and a Gothic cathedral.'

/** Back to front. A walking layer is a sheet of ten engraved frames. */
const LAYERS = [
  { name: 'rays', motion: s.burst },
  { name: 'hills' },
  { name: 'church', motion: s.rises },
  { name: 'cathedral', motion: s.rises },
  { name: 'knight2', walks: true, far: true },
  { name: 'knight1', walks: true, far: true },
  { name: 'land' },
  { name: 'streaks', motion: s.burst },
  { name: 'shadow', walks: true },
  { name: 'king', walks: true },
  { name: 'shrubs' },
] as const

const FRAMES = 10
const COLUMNS = 5
const STEP_MS = 120
const STILL = '(prefers-reduced-motion: reduce)'

/** The pictures load once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [isLit, setIsLit] = useState(false)
  const [isInView, setIsInView] = useState(false)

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
        if (!entry) return
        setIsInView(entry.isIntersecting)
        if (entry.intersectionRatio > 0.35) setIsLit(true)
      },
      { threshold: [0, 0.36] }
    )
    loader.observe(stage)
    watcher.observe(stage)
    return () => {
      loader.disconnect()
      watcher.disconnect()
    }
  }, [])

  // A timer, not a CSS animation: the browser rests between two steps instead
  // of painting the same frame seven times.
  useEffect(() => {
    const stage = stageRef.current
    if (!(stage && isInView) || window.matchMedia(STILL).matches) return
    const walkers = stage.querySelectorAll<HTMLElement>('[data-walks]')
    let frame = 0
    const timer = window.setInterval(() => {
      frame = (frame + 1) % FRAMES
      const across = ((frame % COLUMNS) * 100) / (COLUMNS - 1)
      const down = Math.floor(frame / COLUMNS) * 100
      for (const { style } of walkers) {
        style.backgroundPosition = `${across}% ${down}%`
      }
    }, STEP_MS)
    return () => window.clearInterval(timer)
  }, [isInView])

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={ALT}
      className={cn(
        layers.stage,
        s.stage,
        isNear && s.isNear,
        isLit && s.isLit
      )}
    >
      {LAYERS.map((layer) => (
        <div
          key={layer.name}
          className={cn(
            layers[layer.name],
            s.layer,
            'motion' in layer && layer.motion,
            'far' in layer && s.far
          )}
        >
          <div
            className={cn(s.picture, 'walks' in layer && s.walks)}
            data-walks={'walks' in layer || undefined}
          />
        </div>
      ))}
    </div>
  )
}
