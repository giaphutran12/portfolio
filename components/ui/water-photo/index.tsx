'use client'

import cn from 'clsx'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import { Image } from '@/components/ui/image'
import s from './water-photo.module.css'

const NEAR = '400px 0px'

interface WaterPhotoProps {
  src: string
  alt: string
  sizes: string
  className?: string | undefined
}

/**
 * A photo that the koi bend like the films. The pond only bends a playing
 * video, so a hidden one plays the photo: one picture, no file, no decoding.
 */
export function WaterPhoto({ src, alt, sizes, className }: WaterPhotoProps) {
  const imageRef = useRef<HTMLImageElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const hasGraphics = useSyncExternalStore(onGraphics, getGraphics, () => false)

  useEffect(() => {
    const image = imageRef.current
    const video = videoRef.current
    if (!(hasGraphics && image && video)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stream: MediaStream | undefined
    let isNear = false

    const film = () => {
      if (stream || !image.naturalWidth) return
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')
      if (!(context && 'captureStream' in canvas)) return
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      stream = canvas.captureStream()
      context.drawImage(image, 0, 0)
      video.srcObject = stream
    }
    const follow = () => {
      if (!isNear) {
        video.pause()
        return
      }
      film()
      if (!stream) return
      video.play().catch((error: unknown) => {
        const reason = error instanceof Error ? error.name : 'unknown'
        if (reason !== 'AbortError') {
          console.warn(`[photo] ${src} stays dry: ${reason}`)
        }
      })
    }
    const watcher = new IntersectionObserver(
      ([entry]) => {
        isNear = entry?.isIntersecting === true
        follow()
      },
      { rootMargin: NEAR }
    )
    watcher.observe(video)
    image.addEventListener('load', follow)
    return () => {
      watcher.disconnect()
      image.removeEventListener('load', follow)
      video.pause()
      video.srcObject = null
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [hasGraphics, src])

  return (
    <div className={cn(s.frame, className)} data-floats="">
      <Image ref={imageRef} src={src} alt={alt} fill sizes={sizes} />
      {hasGraphics && (
        <video
          ref={videoRef}
          className={s.film}
          muted
          playsInline
          aria-hidden="true"
          tabIndex={-1}
        />
      )}
    </div>
  )
}
