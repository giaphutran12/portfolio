'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { Dust, Flag, Flecks, Glint, Sky, WIDE, Window } from './details'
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

/** As a day breaks: the dark, the blue hour, the gold. */
const SHADES = ['black', 'night', 'gold'] as const

/** The picture loads once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

const NEXT_VISIT_KEY = 'footer-scene'

const after = (scene: number) => (scene + 1) % SCENES.length

const sceneAt = (scene: number) => SCENES[scene] ?? SCENES[0]

const urlOf = (
  scene: number,
  shade: (typeof SHADES)[number],
  shape: '' | '-tall' = ''
) => `/footer/${sceneAt(scene).file}-${shade}${shape}.avif`

/** A first visit opens on the chess game, a later one on the scene after the last. */
function firstScene(): number {
  try {
    const saved = Number(localStorage.getItem(NEXT_VISIT_KEY))
    return Number.isInteger(saved) && saved >= 0 && saved < SCENES.length
      ? saved
      : 0
  } catch {
    return 0
  }
}

function rememberNext(scene: number) {
  try {
    localStorage.setItem(NEXT_VISIT_KEY, String(after(scene)))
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
    if (isSeen) rememberNext(current)
  }, [isSeen, current])

  /** The slow move over a picture has ended: the next one may come. */
  const turn = async () => {
    const next = after(current)
    const picture = new Image()
    const isWide = window.matchMedia(WIDE).matches
    picture.src = urlOf(next, SHADES[0], isWide ? '' : '-tall')
    try {
      await picture.decode()
    } catch {
      console.warn(`footer: ${picture.src} did not load, the scene stays`)
      return
    }
    setLoaded([current, next])
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setCurrent(next))
    })
  }

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={sceneAt(current).alt}
      data-loads-pictures={isNear || undefined}
      data-seen={isSeen || undefined}
      className={s.stage}
    >
      {loaded.map((scene) => (
        <div
          key={scene}
          className={s.picture}
          data-scene={sceneAt(scene).file}
          data-shown={scene === current || undefined}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && scene === current) {
              turn()
            }
          }}
        >
          {SHADES.map((shade) => (
            <div
              key={shade}
              className={s.shade}
              data-shade={shade}
              style={
                {
                  '--wide': `url("${urlOf(scene, shade)}")`,
                  '--tall': `url("${urlOf(scene, shade, '-tall')}")`,
                } as CSSProperties
              }
            >
              {sceneAt(scene).file === 'baldwin' && <Sky shade={shade} />}
            </div>
          ))}
          {sceneAt(scene).file === 'baldwin' && (
            <>
              <Flag />
              <Glint />
            </>
          )}
          {sceneAt(scene).file === 'around' && <Flecks kind="petals" />}
          {sceneAt(scene).file === 'parley' && (
            <>
              <Window />
              <Dust />
            </>
          )}
          {sceneAt(scene).file === 'upright' && <Flecks kind="motes" />}
          {sceneAt(scene).file === 'chess' && (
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
