'use client'

import { useEffect, useRef, useState } from 'react'
import s from './scene.module.css'

const ALT =
  'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, raises his open hand from the saddle. His knights and their banners stand behind him. Far off on its hill, Jerusalem catches the last light.'

/** The picture loads once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

const PICKS = [
  'The parley',
  'The chess game',
  'The king’s hand',
  'The cross',
  'Nothing. Everything.',
  'Nothing. Everything, by day',
  'King Baldwin',
  'Saladin and the cross',
] as const

const INKS = [
  ['night', 'Night'],
  ['ink', 'Black'],
  ['gold', 'Gold'],
] as const

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [pick, setPick] = useState(0)
  const [ink, setInk] = useState<string>('night')

  useEffect(() => {
    const turn = (event: KeyboardEvent) => {
      let step = 0
      if (event.key === 'ArrowRight') step = 1
      if (event.key === 'ArrowLeft') step = -1
      if (step) setPick((now) => (now + step + PICKS.length) % PICKS.length)
    }
    window.addEventListener('keydown', turn)
    return () => window.removeEventListener('keydown', turn)
  }, [])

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
    <>
      <div
        ref={stageRef}
        role="img"
        aria-label={ALT}
        data-loads-pictures={isNear || undefined}
        className={s.stage}
        style={{
          backgroundImage: `url(/footer/pick/${pick + 1}-${ink}.avif)`,
        }}
      />
      <div className={s.picker}>
        <div className={s.head}>
          <p>
            {pick + 1}. {PICKS[pick]}
          </p>
          <div className={s.inks}>
            {INKS.map(([id, name]) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === ink}
                onClick={() => setInk(id)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className={s.thumbs}>
          {PICKS.map((name, index) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              aria-pressed={index === pick}
              onClick={() => setPick(index)}
              style={{
                backgroundImage: `url(/footer/pick/${index + 1}-small.avif)`,
              }}
            />
          ))}
        </div>
      </div>
    </>
  )
}
