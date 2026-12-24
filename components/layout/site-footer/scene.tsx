'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { crossOver, type Shot } from './crossing'
import { Dust, Flag, Glint, Motes, Window } from './details'
import { Petals } from './petals'
import s from './scene.module.css'
import { WIDE } from './wide'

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
    alt: 'An engraving: Saladin, in a long black cloak, walks around a cross carved into the stone floor. Petals fall on it and stay.',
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

const before = (scene: number) => (scene + SCENES.length - 1) % SCENES.length

const sceneAt = (scene: number) => SCENES[scene] ?? SCENES[0]

const urlOf = (
  scene: number,
  shade: (typeof SHADES)[number],
  shape: '' | '-tall' = ''
) => `/footer/${sceneAt(scene).file}-${shade}${shape}.avif`

/** Waits until every shade of a scene can be painted, also from the cache. */
const decodeDrawings = (scene: number) => {
  const shape = window.matchMedia(WIDE).matches ? '' : '-tall'
  return Promise.all(
    SHADES.map((shade) => {
      const picture = new Image()
      picture.src = urlOf(scene, shade, shape)
      return picture.decode()
    })
  )
}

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
  /** The first drawing is there. Every later one is decoded before it comes. */
  const [isDrawn, setIsDrawn] = useState(false)
  const [isSeen, setIsSeen] = useState(false)
  const [current, setCurrent] = useState(0)
  /** The scene that is on its way in. */
  const [coming, setComing] = useState<number | null>(null)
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
        decodeDrawings(first).then(
          () => setIsDrawn(true),
          () => console.warn(`footer: ${sceneAt(first).file} did not load`)
        )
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
    try {
      await decodeDrawings(next)
    } catch {
      console.warn(
        `footer: ${sceneAt(next).file} did not load, the scene stays`
      )
      return
    }
    setIsDrawn(true)
    setLoaded([current, next])
    setComing(next)
  }

  useEffect(() => {
    const stage = stageRef.current
    if (!stage || coming === null) return
    const shotOf = (scene: number): Shot | null => {
      const { file } = sceneAt(scene)
      const box = stage.querySelector(`[data-scene="${file}"]`)?.parentElement
      return box ? { way: file, box } : null
    }
    const [leaving, arriving] = [shotOf(before(coming)), shotOf(coming)]
    const stop =
      leaving && arriving
        ? crossOver(stage, leaving, arriving, {
            isWide: window.matchMedia(WIDE).matches,
            onCovered: () => setCurrent(coming),
            onEnd: () => {
              setLoaded([coming])
              setComing(null)
            },
          })
        : null
    if (stop) {
      stage.dataset.veiled = 'true'
      return () => {
        stop()
        delete stage.dataset.veiled
      }
    }
    console.info('footer: no veil here, the scenes fade')
    const frame = requestAnimationFrame(() => {
      setCurrent(coming)
      setComing(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [coming])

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
        <div key={scene} className={s.shot}>
          <div
            className={s.picture}
            data-scene={sceneAt(scene).file}
            data-shown={scene === current || undefined}
            onAnimationEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                scene === current &&
                coming === null
              ) {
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
              />
            ))}
            {sceneAt(scene).file === 'baldwin' && (
              <>
                <Flag />
                <Glint />
              </>
            )}
            {isDrawn && sceneAt(scene).file === 'around' && (
              <Petals isFalling={isSeen && scene === current} />
            )}
            {sceneAt(scene).file === 'parley' && (
              <>
                <Window />
                <Dust />
              </>
            )}
            {sceneAt(scene).file === 'upright' && <Motes />}
            {sceneAt(scene).file === 'chess' && (
              <>
                <div className={s.glow} />
                <div className={s.flame} />
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
