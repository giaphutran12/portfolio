'use client'

import NextImage, { type ImageProps as NextImageProps } from 'next/image'
import type { CSSProperties, Ref } from 'react'

type ImageProps = Omit<
  NextImageProps,
  'alt' | 'fill' | 'placeholder' | 'width' | 'height'
> & {
  alt?: string
  objectFit?: CSSProperties['objectFit']
  ref?: Ref<HTMLImageElement>
}

/** A picture that fills its frame. */
export function Image({
  alt = '',
  loading = 'lazy',
  objectFit = 'cover',
  quality = 90,
  style,
  ...props
}: ImageProps) {
  return (
    <NextImage
      fill
      alt={alt}
      loading={loading}
      quality={quality}
      style={{ objectFit, ...style }}
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      {...props}
    />
  )
}
