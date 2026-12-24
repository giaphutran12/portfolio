'use client'

import cn from 'clsx'
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Image } from '@/components/ui/image'
import { prefersStillness } from '@/lib/climb-start'
import { savesData } from '@/lib/hooks/use-prefetch'
import s from './demo-clip.module.css'

const LOAD_MARGIN = '1200px 0px'
const PLAY_SHAPE =
  'M5 3.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4L6.2 2.5A.8.8 0 0 0 5 3.2Z'
const SPEAKER_SHAPE =
  'M7.6 2.3 4.4 5H2.3a.8.8 0 0 0-.8.8v4.4c0 .4.4.8.8.8h2.1l3.2 2.7c.5.4 1.2.1 1.2-.6V2.9c0-.7-.7-1-1.2-.6Z'
const WAVE_SHAPE = 'M11 5.5a3.5 3.5 0 0 1 0 5M12.9 3.5a6.4 6.4 0 0 1 0 9'
const PAUSE_SHAPE =
  'M4 3.5A.8.8 0 0 1 4.8 2.7h1.4a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8H4.8a.8.8 0 0 1-.8-.8Zm5 0a.8.8 0 0 1 .8-.8h1.4a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8H9.8a.8.8 0 0 1-.8-.8Z'
const PLAY_THRESHOLD = 0.4

type Stage = 'waiting' | 'loading' | 'showing' | 'failed'

export function playFilm(player: HTMLVideoElement, complaint: string) {
  player.play().catch((error: unknown) => {
    const reason = error instanceof Error ? error.name : 'unknown'
    if (reason !== 'AbortError') console.warn(`${complaint}: ${reason}`)
  })
}

function watchFrame(
  frame: Element,
  onNear: () => void,
  onInView: (isInView: boolean) => void
): () => void {
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      onNear()
      near.disconnect()
    },
    { rootMargin: LOAD_MARGIN }
  )
  const inView = new IntersectionObserver(
    ([entry]) => onInView((entry?.intersectionRatio ?? 0) >= PLAY_THRESHOLD),
    { threshold: [0, PLAY_THRESHOLD] }
  )
  near.observe(frame)
  inView.observe(frame)
  return () => {
    near.disconnect()
    inView.disconnect()
  }
}

function useStage(
  frameRef: RefObject<HTMLElement | null>,
  video: string | undefined
) {
  const [stage, setStage] = useState<Stage>('waiting')
  const [isInView, setIsInView] = useState(false)

  useEffect(() => {
    const frame = frameRef.current
    if (!(frame && video) || prefersStillness() || savesData()) return
    const load = () => setStage((now) => (now === 'waiting' ? 'loading' : now))
    return watchFrame(frame, load, setIsInView)
  }, [frameRef, video])

  return { stage, setStage, isInView }
}

function Speaker({ isLoud }: { isLoud: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d={SPEAKER_SHAPE} />
      {isLoud && <path className={s.wave} d={WAVE_SHAPE} />}
    </svg>
  )
}

interface SoundButtonProps {
  name: string
  isLoud: boolean
  isCompact: boolean
  onClick: () => void
}

function SoundButton({ name, isLoud, isCompact, onClick }: SoundButtonProps) {
  const words = isLoud ? 'Mute' : 'Sound on'
  return (
    <button
      type="button"
      className={cn(s.control, isCompact && s.isRound)}
      aria-label={`${isLoud ? 'Mute' : 'Turn on sound for'} the ${name} film`}
      onClick={onClick}
    >
      {isCompact ? <Speaker isLoud={isLoud} /> : words}
    </button>
  )
}

interface PauseButtonProps {
  name: string
  isPaused: boolean
  onClick: () => void
}

function PauseButton({ name, isPaused, onClick }: PauseButtonProps) {
  return (
    <button
      type="button"
      className={cn(s.control, s.isRound)}
      aria-label={`${isPaused ? 'Play' : 'Pause'} the ${name} clip`}
      onClick={onClick}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={isPaused ? PLAY_SHAPE : PAUSE_SHAPE} />
      </svg>
    </button>
  )
}

function useFilm(name: string, isInView: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isPaused, setIsPaused] = useState(false)
  const [isLoud, setIsLoud] = useState(false)

  useEffect(() => {
    const player = videoRef.current
    if (!player) return
    if (isInView && !isPaused)
      playFilm(player, `[demo] ${name} did not autoplay`)
    else player.pause()
  }, [isInView, isPaused, name])

  const togglePause = () => setIsPaused(!isPaused)

  const toggleSound = () => {
    if (videoRef.current) videoRef.current.muted = isLoud
    setIsLoud(!isLoud)
    setIsPaused(false)
  }

  return { videoRef, isPaused, isLoud, togglePause, toggleSound }
}

interface PlayerProps {
  name: string
  video: string
  stage: Stage
  isInView: boolean
  hasSound: boolean
  isCompact: boolean
  onStage: (stage: Stage) => void
}

function Player({
  name,
  video,
  stage,
  isInView,
  hasSound,
  isCompact,
  onStage,
}: PlayerProps) {
  const { videoRef, isPaused, isLoud, togglePause, toggleSound } = useFilm(
    name,
    isInView
  )
  const isShowing = stage === 'showing'

  const showStill = () => {
    console.warn(`[demo] ${name} clip failed to load, showing a still`)
    onStage('failed')
  }

  return (
    <>
      <video
        ref={videoRef}
        src={video}
        className={cn(s.video, isShowing && s.isShowing)}
        muted={!isLoud}
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={() => onStage('showing')}
        onError={showStill}
      />
      {isShowing && (
        <div className={cn(s.controls, isCompact && s.isCompact)}>
          {hasSound && (
            <SoundButton
              name={name}
              isLoud={isLoud}
              isCompact={isCompact}
              onClick={toggleSound}
            />
          )}
          <PauseButton name={name} isPaused={isPaused} onClick={togglePause} />
        </div>
      )}
    </>
  )
}

interface DemoClipProps {
  name: string
  alt: string
  video?: string | undefined
  poster?: string | undefined
  hasSound?: boolean | undefined
  isCompact?: boolean
  sizes: string
  className?: string | undefined
  children?: ReactNode
}

export function DemoClip({
  name,
  alt,
  video,
  poster,
  hasSound = false,
  isCompact = false,
  sizes,
  className,
  children,
}: DemoClipProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const { stage, setStage, isInView } = useStage(frameRef, video)
  const hasPlayer = stage === 'loading' || stage === 'showing'

  return (
    <div ref={frameRef} className={cn(s.frame, className)} data-floats="">
      {poster ? (
        <Image src={poster} alt={alt} fill sizes={sizes} placeholder="empty" />
      ) : (
        children
      )}
      {video && hasPlayer && (
        <Player
          name={name}
          video={video}
          stage={stage}
          isInView={isInView}
          hasSound={hasSound}
          isCompact={isCompact}
          onStage={setStage}
        />
      )}
    </div>
  )
}
