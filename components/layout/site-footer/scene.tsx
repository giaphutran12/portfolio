'use client'

import { useEffect, useRef, useState } from 'react'
import s from './scene.module.css'

const ALT =
  'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, raises his open hand from the saddle. His knights and their banners stand behind him. Far off on its hill, Jerusalem catches the last light.'

/** The picture loads once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

const PICKS = [
  ['1 The mask', 'r'],
  ['2 The ride out', 'r'],
  ['3 Stop the war', 'l'],
  ['4 The meeting', 'r'],
  ['5 From behind', 'r'],
  ['6 The banners', 'r'],
  ['7 Jerusalem at dawn', 'r'],
  ['8 The sick king', 'r'],
  ['9 Jerusalem has come', 'r'],
  ['10 The parley', 'r'],
  ['11 The chess game', 'r'],
  ['12 The True Cross', 'r'],
  ['13 After Hattin', 'r'],
  ['14 Rise a knight', 'r'],
  ['15 Fire over the walls', 'l'],
  ['16 The towers fall', 'l'],
  ['17 Nothing. Everything.', 'r'],
  ['18 The cross picked up', 'r'],
] as const

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [pick, setPick] = useState(0)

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
    const footer = stageRef.current?.closest('footer')
    if (footer) footer.dataset.links = PICKS[pick]?.[1] ?? 'r'
  }, [pick])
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
    <>
      <div
        ref={stageRef}
        role="img"
        aria-label={ALT}
        data-loads-pictures={isNear || undefined}
        className={s.stage}
        style={{ backgroundImage: `url(/footer/pick/${pick + 1}.avif)` }}
      />
      <div className={s.picker}>
        <p>{PICKS[pick]?.[0]}</p>
        {PICKS.map(([name], index) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-pressed={index === pick}
            onClick={() => setPick(index)}
          >
            {index + 1}
          </button>
        ))}
      </div>
    </>
  )
}
