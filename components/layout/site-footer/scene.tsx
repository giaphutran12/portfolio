'use client'

import { useEffect, useRef, useState } from 'react'
import s from './scene.module.css'

const SCENES = [
  {
    file: 'chess',
    alt: 'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, thinks over a game of chess by the light of an oil lamp. The chair across from him is empty.',
  },
  {
    file: 'parley',
    alt: 'An engraving: Baldwin IV in white and Saladin in black meet alone on horseback in front of the dark castle of Kerak. One window is lit.',
  },
  {
    file: 'around',
    alt: 'An engraving: Saladin, in a long black cloak, walks around a cross carved into the stone floor. Petals lie on it.',
  },
  {
    file: 'upright',
    alt: 'An engraving: Saladin sets a fallen cross upright again on a small table and lets go of it.',
  },
  {
    file: 'baldwin',
    alt: 'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, raises his open hand from the saddle. A knight behind him carries the flag.',
  },
] as const

/** The picture loads once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

const EACH_SCENE_MS = 60_000

const NEXT_VISIT_KEY = 'footer-scene'

const after = (index: number) => (index + 1) % SCENES.length

const urlOf = (index: number) => `/footer/${SCENES[index]?.file}.avif`

/** A first visit opens on the chess game, a later one on the scene after the last. */
function firstScene(): number {
  try {
    const saved = Number(localStorage.getItem(NEXT_VISIT_KEY))
    return SCENES[saved] ? saved : 0
  } catch {
    return 0
  }
}

function rememberNext(index: number) {
  try {
    localStorage.setItem(NEXT_VISIT_KEY, String(after(index)))
  } catch {
    console.info(
      'footer: storage is closed, every visit opens on the chess game'
    )
  }
}

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [isSeen, setIsSeen] = useState(false)
  const [current, setCurrent] = useState(0)
  const [loaded, setLoaded] = useState<readonly number[]>([])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const loader = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        const first = firstScene()
        setCurrent(first)
        setLoaded([first])
        setIsNear(true)
        loader.disconnect()
      },
      { rootMargin: LOAD_AHEAD }
    )
    loader.observe(stage)
    return () => loader.disconnect()
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    if (!(stage && isNear)) return
    const watcher = new IntersectionObserver(
      ([entry]) => setIsSeen(entry?.isIntersecting ?? false),
      { threshold: 0.4 }
    )
    watcher.observe(stage)
    return () => watcher.disconnect()
  }, [isNear])

  useEffect(() => {
    if (!isSeen) return
    rememberNext(current)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let isOver = false
    const turn = setTimeout(async () => {
      const next = after(current)
      const picture = new Image()
      picture.src = urlOf(next)
      try {
        await picture.decode()
      } catch {
        console.warn(`footer: ${urlOf(next)} did not load, the scene stays`)
        return
      }
      if (isOver) return
      setLoaded((now) => [...new Set([...now, next])])
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setCurrent(next))
      })
    }, EACH_SCENE_MS)
    return () => {
      isOver = true
      clearTimeout(turn)
    }
  }, [isSeen, current])

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={SCENES[current]?.alt}
      data-loads-pictures={isNear || undefined}
      className={s.stage}
    >
      {loaded.map((index) => (
        <div
          key={SCENES[index]?.file}
          className={s.picture}
          data-shown={index === current || undefined}
          style={{ backgroundImage: `url("${urlOf(index)}")` }}
        >
          {index === 0 && (
            <>
              <div className={s.glow} />
              <div className={s.flame} />
            </>
          )}
        </div>
      ))}
    </div>
  )
}
