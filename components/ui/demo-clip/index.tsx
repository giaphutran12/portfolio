'use client'

import cn from 'clsx'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Image } from '@/components/ui/image'
import s from './demo-clip.module.css'

const LOAD_MARGIN = '500px 0px'
const PLAY_SHAPE =
  'M5 3.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4L6.2 2.5A.8.8 0 0 0 5 3.2Z'
const SPEAKER_SHAPE =
  'M7.6 2.3 4.4 5H2.3a.8.8 0 0 0-.8.8v4.4c0 .4.4.8.8.8h2.1l3.2 2.7c.5.4 1.2.1 1.2-.6V2.9c0-.7-.7-1-1.2-.6Z'
const WAVE_SHAPE = 'M11 5.5a3.5 3.5 0 0 1 0 5M12.9 3.5a6.4 6.4 0 0 1 0 9'
const PAUSE_SHAPE =
  'M4 3.5A.8.8 0 0 1 4.8 2.7h1.4a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8H4.8a.8.8 0 0 1-.8-.8Zm5 0a.8.8 0 0 1 .8-.8h1.4a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8H9.8a.8.8 0 0 1-.8-.8Z'
const PLAY_THRESHOLD = 0.4

interface DemoClipProps {
  name: string
  alt: string
  video?: string | undefined
  poster?: string | undefined
  hasSound?: boolean | undefined
  pushesField?: boolean
  isCompact?: boolean
  sizes: string
  className?: string | undefined
  children?: ReactNode
}

function Speaker({ isLoud }: { isLoud: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d={SPEAKER_SHAPE} />
      {isLoud && <path className={s.wave} d={WAVE_SHAPE} />}
    </svg>
  )
}

function prefersStillPictures() {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    connection?.saveData === true
  )
}

export function DemoClip({
  name,
  alt,
  video,
  poster,
  hasSound = false,
  pushesField = false,
  isCompact = false,
  sizes,
  className,
  children,
}: DemoClipProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isNear, setIsNear] = useState(false)
  const [isInView, setIsInView] = useState(false)
  const [isShowing, setIsShowing] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [isLoud, setIsLoud] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    const frame = frameRef.current
    if (!(frame && video) || prefersStillPictures()) return

    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setIsNear(true)
          near.disconnect()
        }
      },
      { rootMargin: LOAD_MARGIN }
    )
    const inView = new IntersectionObserver(
      ([entry]) =>
        setIsInView((entry?.intersectionRatio ?? 0) >= PLAY_THRESHOLD),
      { threshold: [0, PLAY_THRESHOLD] }
    )
    near.observe(frame)
    inView.observe(frame)
    return () => {
      near.disconnect()
      inView.disconnect()
    }
  }, [video])

  useEffect(() => {
    const player = videoRef.current
    if (!(player && isNear)) return
    if (isInView && !isPaused) {
      player.play().catch((error: unknown) => {
        const reason = error instanceof Error ? error.name : 'unknown'
        if (reason !== 'AbortError') {
          console.warn(`[demo] ${name} did not autoplay: ${reason}`)
        }
      })
    } else {
      player.pause()
    }
  }, [isNear, isInView, isPaused, name])

  const toggleSound = () => {
    const player = videoRef.current
    if (!player) return
    if (!isLoud) player.currentTime = 0
    player.muted = isLoud
    setIsLoud(!isLoud)
    setIsPaused(false)
  }

  const soundLabel = isLoud ? 'Mute' : 'Sound on'
  const hasPlayer = Boolean(video) && isNear && !hasFailed

  return (
    <div
      ref={frameRef}
      className={cn(s.frame, className)}
      data-pushes-field={pushesField || undefined}
    >
      {poster ? (
        <Image src={poster} alt={alt} fill sizes={sizes} placeholder="empty" />
      ) : (
        children
      )}
      {hasPlayer && (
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
          onPlaying={() => setIsShowing(true)}
          onError={() => {
            console.warn(`[demo] ${name} clip failed to load, showing a still`)
            setHasFailed(true)
          }}
        />
      )}
      {hasPlayer && isShowing && (
        <div className={cn(s.controls, isCompact && s.isCompact)}>
          {hasSound && (
            <button
              type="button"
              className={cn(s.control, isCompact && s.isRound)}
              aria-label={`${isLoud ? 'Mute' : 'Restart with sound:'} the ${name} film`}
              onClick={toggleSound}
            >
              {isCompact ? <Speaker isLoud={isLoud} /> : soundLabel}
            </button>
          )}
          <button
            type="button"
            className={cn(s.control, s.isRound)}
            aria-label={`${isPaused ? 'Play' : 'Pause'} the ${name} clip`}
            onClick={() => setIsPaused(!isPaused)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d={isPaused ? PLAY_SHAPE : PAUSE_SHAPE} />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
