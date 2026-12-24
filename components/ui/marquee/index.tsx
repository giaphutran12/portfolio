'use client'

import cn from 'clsx'
import { useIntersectionObserver, useResizeObserver } from 'hamo'
import { useLenis } from 'lenis/react'
import { type HTMLAttributes, useId, useRef } from 'react'
import { useTempus } from 'tempus/react'
import { modulo } from '@/utils/animation'
import s from './marquee.module.css'

const PIXELS_A_MS = 0.1

function getHash(input: string) {
  let hash = 0

  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i)
    hash |= 0
  }
  return hash
}

interface MarqueeProps extends HTMLAttributes<HTMLElement> {
  repeat?: number
  speed?: number
  scrollVelocity?: boolean
  reversed?: boolean
  pauseOnHover?: boolean
}

export function Marquee({
  children,
  className,
  repeat = 2,
  speed = 1,
  scrollVelocity = true,
  reversed = false,
  pauseOnHover = false,
  onMouseEnter,
  onMouseLeave,
  ...props
}: MarqueeProps) {
  const [setRectRef, getEntry] = useResizeObserver({ lazy: true })
  const [setIntersectionRef, intersection] = useIntersectionObserver()
  const lenis = useLenis()
  const id = useId()
  const itemsRef = useRef<HTMLDivElement[]>([])
  const offsetRef = useRef(getHash(id) % 10000)
  const isHoveredRef = useRef(false)

  const move = (pixels: number, width: number) => {
    offsetRef.current = modulo(offsetRef.current + pixels, width)
    for (const item of itemsRef.current) {
      item.style.transform = `translate3d(${-offsetRef.current}px,0,0)`
    }
  }

  useTempus((_, deltaTime) => {
    const width = getEntry()?.borderBoxSize[0]?.inlineSize
    const isPaused = pauseOnHover && isHoveredRef.current
    if (!(width && intersection?.isIntersecting) || isPaused) return
    const scrolled = scrollVelocity ? (lenis?.velocity ?? 0) : 0
    const pace = speed * PIXELS_A_MS * (1 + Math.abs(scrolled / 5))
    move(deltaTime * (reversed ? -pace : pace), width)
  })

  return (
    <section
      ref={setIntersectionRef}
      className={cn(className, s.marquee)}
      aria-live="off"
      aria-label="Scrolling content"
      onMouseEnter={(event) => {
        isHoveredRef.current = true
        onMouseEnter?.(event)
      }}
      onMouseLeave={(event) => {
        isHoveredRef.current = false
        onMouseLeave?.(event)
      }}
      {...props}
    >
      {Array.from({ length: repeat }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: the copies are the same and never change places
          key={`marquee-item-${i}`}
          className={s.inner}
          aria-hidden={i !== 0}
          data-nosnippet={i !== 0 ? '' : undefined}
          ref={(node) => {
            if (!node) return
            itemsRef.current[i] = node
            if (i === 0) setRectRef(node)
          }}
        >
          {children}
        </div>
      ))}
    </section>
  )
}
