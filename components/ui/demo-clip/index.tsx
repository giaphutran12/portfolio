'use client'

import cn from 'clsx'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Image } from '@/components/ui/image'
import s from './demo-clip.module.css'

const LOAD_MARGIN = '400px 0px'
const PLAY_THRESHOLD = 0.4

interface DemoClipProps {
  name: string
  alt: string
  video?: string | undefined
  poster?: string | undefined
  sizes: string
  className?: string | undefined
  children?: ReactNode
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

  const hasPlayer = Boolean(video) && isNear && !hasFailed

  return (
    <div ref={frameRef} className={cn(s.frame, className)}>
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
          muted
          loop
          playsInline
          preload="auto"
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
        <button
          type="button"
          className={s.toggle}
          aria-label={`${isPaused ? 'Play' : 'Pause'} the ${name} clip`}
          onClick={() => setIsPaused(!isPaused)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {isPaused ? (
              <path d="M5 3.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4L6.2 2.5A.8.8 0 0 0 5 3.2Z" />
            ) : (
              <path d="M4 3.5A.8.8 0 0 1 4.8 2.7h1.4a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8H4.8a.8.8 0 0 1-.8-.8Zm5 0a.8.8 0 0 1 .8-.8h1.4a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8H9.8a.8.8 0 0 1-.8-.8Z" />
            )}
          </svg>
        </button>
      )}
    </div>
  )
}
