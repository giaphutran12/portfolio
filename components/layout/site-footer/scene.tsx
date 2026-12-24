'use client'

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { crossOver } from './crossing'
import { Dust, Flag, Glint, Motes, Window } from './details'
import { Petals } from './petals'
import s from './scene.module.css'
import {
  after,
  before,
  decodeDrawings,
  firstScene,
  rememberNext,
  SHADES,
  sceneAt,
  urlOf,
} from './scenes'

/** The picture loads once this much of the page is left above the scene. */
const LOAD_AHEAD = '1200px 0px'

const DETAILS = {
  chess: (
    <>
      <div className={s.glow} />
      <div className={s.flame} />
    </>
  ),
  parley: (
    <>
      <Window />
      <Dust />
    </>
  ),
  upright: <Motes />,
  baldwin: (
    <>
      <Flag />
      <Glint />
    </>
  ),
}

interface Show {
  phase: 'far' | 'resting' | 'crossing' | 'uncovering' | 'faded'
  scene: number
}

/** The scene that is on its way in. */
function comingIn({ phase, scene }: Show): number | null {
  if (phase === 'crossing') return after(scene)
  return phase === 'uncovering' ? scene : null
}

function loadedIn({ phase, scene }: Show): readonly number[] {
  if (phase === 'far') return []
  if (phase === 'resting') return [scene]
  if (phase === 'crossing') return [scene, after(scene)]
  return [before(scene), scene]
}

function watchView(
  stage: Element,
  options: IntersectionObserverInit,
  onChange: (isInView: boolean) => void
): () => void {
  const watcher = new IntersectionObserver(
    ([entry]) => onChange(entry?.isIntersecting ?? false),
    options
  )
  watcher.observe(stage)
  return () => watcher.disconnect()
}

export function Scene() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [show, setShow] = useState<Show>({ phase: 'far', scene: 0 })
  /** The first drawing is there. Every later one is decoded before it comes. */
  const [isDrawn, setIsDrawn] = useState(false)
  const [isSeen, setIsSeen] = useState(false)
  const isNear = show.phase !== 'far'
  const coming = comingIn(show)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage || isNear) return
    return watchView(stage, { rootMargin: LOAD_AHEAD }, (isInView) => {
      if (!isInView) return
      const first = firstScene()
      setShow({ phase: 'resting', scene: first })
      decodeDrawings(first).then(
        () => setIsDrawn(true),
        () => console.warn(`footer: ${sceneAt(first).file} did not load`)
      )
    })
  }, [isNear])

  useEffect(() => {
    const stage = stageRef.current
    if (!(stage && isNear)) return
    return watchView(stage, { threshold: 0.4 }, setIsSeen)
  }, [isNear])

  useEffect(() => {
    if (isSeen) rememberNext(show.scene)
  }, [isSeen, show.scene])

  /** The slow move over a picture has ended: the next one may come. */
  const turn = async () => {
    const next = after(show.scene)
    try {
      await decodeDrawings(next)
    } catch {
      console.warn(
        `footer: ${sceneAt(next).file} did not load, the scene stays`
      )
      return
    }
    setIsDrawn(true)
    setShow({ phase: 'crossing', scene: show.scene })
  }

  useEffect(() => {
    const stage = stageRef.current
    if (!stage || coming === null) return
    const stop = crossOver(
      stage,
      sceneAt(before(coming)).file,
      sceneAt(coming).file,
      () => setShow({ phase: 'uncovering', scene: coming }),
      () => setShow({ phase: 'resting', scene: coming })
    )
    if (stop) return stop
    console.info('footer: no veil here, the scenes fade')
    const frame = requestAnimationFrame(() =>
      setShow({ phase: 'faded', scene: coming })
    )
    return () => cancelAnimationFrame(frame)
  }, [coming])

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={sceneAt(show.scene).alt}
      data-loads-pictures={isNear || undefined}
      data-seen={isSeen || undefined}
      className={s.stage}
    >
      {loadedIn(show).map((scene) => {
        const isShown = scene === show.scene
        return (
          <Picture
            key={scene}
            scene={scene}
            isShown={isShown}
            petals={isDrawn && <Petals isFalling={isSeen && isShown} />}
            onMoveEnd={isShown && coming === null ? turn : undefined}
          />
        )
      })}
    </div>
  )
}

interface PictureProps {
  scene: number
  isShown: boolean
  petals: ReactNode
  onMoveEnd: (() => void) | undefined
}

function Picture({ scene, isShown, petals, onMoveEnd }: PictureProps) {
  const { file } = sceneAt(scene)
  return (
    <div className={s.shot}>
      <div
        className={s.picture}
        data-scene={file}
        data-shown={isShown || undefined}
        onAnimationEnd={({ target, currentTarget }) => {
          if (target === currentTarget) onMoveEnd?.()
        }}
      >
        {SHADES.map((shade) => (
          <div
            key={shade}
            className={s.shade}
            data-shade={shade}
            style={
              {
                '--wide': `url("${urlOf(scene, shade, 'wide')}")`,
                '--tall': `url("${urlOf(scene, shade, 'tall')}")`,
              } as CSSProperties
            }
          />
        ))}
        {file === 'around' ? petals : DETAILS[file]}
      </div>
    </div>
  )
}
