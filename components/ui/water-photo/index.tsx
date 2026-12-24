'use client'

import cn from 'clsx'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import { playFilm } from '@/components/ui/demo-clip'
import { Image } from '@/components/ui/image'
import { prefersStillness } from '@/lib/climb-start'
import s from './water-photo.module.css'

const NEAR = '400px 0px'

function streamOf(image: HTMLImageElement): MediaStream | undefined {
  if (!image.naturalWidth) return undefined
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!(context && 'captureStream' in canvas)) return undefined
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const stream = canvas.captureStream()
  context.drawImage(image, 0, 0)
  return stream
}

class PhotoFilm {
  private stream: MediaStream | undefined
  private isNear = false
  private readonly watcher = new IntersectionObserver(
    ([entry]) => {
      this.isNear = entry?.isIntersecting === true
      this.follow()
    },
    { rootMargin: NEAR }
  )

  constructor(
    private readonly image: HTMLImageElement,
    private readonly video: HTMLVideoElement,
    private readonly src: string
  ) {
    this.watcher.observe(video)
    image.addEventListener('load', this.follow)
  }

  end() {
    const { watcher, image, video, stream } = this
    watcher.disconnect()
    image.removeEventListener('load', this.follow)
    video.pause()
    video.srcObject = null
    for (const track of stream?.getTracks() ?? []) track.stop()
  }

  private readonly follow = () => {
    if (!this.isNear) return this.video.pause()
    if (!this.stream) this.film()
    if (this.stream) playFilm(this.video, `[photo] ${this.src} stays dry`)
  }

  private film() {
    this.stream = streamOf(this.image)
    if (this.stream) this.video.srcObject = this.stream
  }
}

interface WaterPhotoProps {
  src: string
  alt: string
  sizes: string
  className?: string | undefined
}

export function WaterPhoto({ src, alt, sizes, className }: WaterPhotoProps) {
  const imageRef = useRef<HTMLImageElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const hasGraphics = useSyncExternalStore(onGraphics, getGraphics, () => false)

  useEffect(() => {
    const image = imageRef.current
    const video = videoRef.current
    if (!(hasGraphics && image && video) || prefersStillness()) return
    const film = new PhotoFilm(image, video, src)
    return () => film.end()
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
