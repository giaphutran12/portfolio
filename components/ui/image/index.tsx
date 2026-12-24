'use client'

import cn from 'clsx'
import NextImage, { type ImageProps as NextImageProps } from 'next/image'
import type { CSSProperties, Ref } from 'react'
import { breakpoints } from '@/styles/config'
import s from './image.module.css'

export type ImageProps = Omit<NextImageProps, 'objectFit' | 'alt'> & {
  objectFit?: CSSProperties['objectFit']
  block?: boolean
  mobileSize?: `${number}vw`
  desktopSize?: `${number}vw`
  ref?: Ref<HTMLImageElement>
  alt?: string
  aspectRatio?: number
}

const toBase64 = (str: string) =>
  typeof window === 'undefined'
    ? Buffer.from(str).toString('base64')
    : btoa(str)

const generateShimmer = (w: number, h: number) => `
  <svg width="${w}" height="${h}" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>
      <linearGradient id="g">
        <stop stop-color="rgba(255,255,255,0.1)" offset="20%" />
        <stop stop-color="rgba(255,255,255,0.2)" offset="50%" />
        <stop stop-color="rgba(255,255,255,0.1)" offset="70%" />
      </linearGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="rgba(0,0,0,0)" />
    <rect id="r" width="${w}" height="${h}" fill="url(#g)" />
    <animate xlink:href="#r" attributeName="x" from="-${w}" to="${w}" dur="1s" repeatCount="indefinite"  />
  </svg>`

const SHIMMER_WIDTH = 700

function shimmerOf(aspectRatio: number): string {
  const height = Math.round(SHIMMER_WIDTH / aspectRatio)
  return `data:image/svg+xml;base64,${toBase64(generateShimmer(SHIMMER_WIDTH, height))}`
}

const isSvgFile = (src: NextImageProps['src']) =>
  typeof src === 'string' && src.includes('.svg')

interface Waiting {
  src: NextImageProps['src']
  placeholder: NextImageProps['placeholder']
  blurDataURL: string | undefined
  aspectRatio: number | undefined
}

function waitingLook({ src, placeholder, blurDataURL, aspectRatio }: Waiting) {
  if (placeholder !== 'blur' || blurDataURL) return { placeholder, blurDataURL }
  if (isSvgFile(src) || !aspectRatio) {
    return { placeholder: 'empty' as const, blurDataURL }
  }
  return { placeholder, blurDataURL: shimmerOf(aspectRatio) }
}

export function Image({
  style,
  className,
  objectFit = 'cover',
  quality = 90,
  alt = '',
  fill,
  block = !fill,
  width = block ? 1 : undefined,
  height = block ? 1 : undefined,
  mobileSize = '100vw',
  desktopSize = '100vw',
  sizes,
  src,
  unoptimized,
  ref,
  aspectRatio,
  placeholder = 'blur',
  blurDataURL,
  preload = false,
  loading = preload ? 'eager' : 'lazy',
  ...props
}: ImageProps) {
  if (!src) return null

  const waiting = waitingLook({ src, placeholder, blurDataURL, aspectRatio })

  return (
    <NextImage
      ref={ref}
      fill={!block}
      {...(width !== undefined && { width })}
      {...(height !== undefined && { height })}
      loading={loading}
      quality={quality}
      alt={alt}
      style={{
        objectFit,
        ...(block && aspectRatio ? { aspectRatio } : {}),
        ...style,
      }}
      className={cn(className, block && s.block)}
      sizes={
        sizes ||
        `(max-width: ${breakpoints.dt}px) ${mobileSize}, ${desktopSize}`
      }
      src={src}
      unoptimized={unoptimized || isSvgFile(src)}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      {...(waiting.placeholder && { placeholder: waiting.placeholder })}
      {...(waiting.blurDataURL && { blurDataURL: waiting.blurDataURL })}
      preload={preload}
      {...props}
    />
  )
}
