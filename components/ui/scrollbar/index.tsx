'use client'

import { useRect } from 'hamo'
import type Lenis from 'lenis'
import { useLenis } from 'lenis/react'
import { type RefObject, useEffect, useRef } from 'react'
import { mapRange } from '@/utils/math'
import s from './scrollbar.module.css'

interface Heights {
  innerHeight: number
  thumbHeight: number
}

class ThumbDrag {
  private readonly dropped = new AbortController()
  private start: number | null = null

  constructor(
    thumb: HTMLElement,
    private readonly lenis: Lenis | undefined,
    private readonly heights: Heights
  ) {
    const { signal } = this.dropped
    thumb.addEventListener('pointerdown', this.grab, { signal })
    window.addEventListener('pointermove', this.move, { signal })
    window.addEventListener('pointerup', this.letGo, { signal })
  }

  end() {
    this.dropped.abort()
  }

  private readonly grab = (event: PointerEvent) => {
    this.start = event.offsetY
    document.documentElement.classList.add('scrollbar-grabbing')
  }

  private readonly letGo = () => {
    this.start = null
    document.documentElement.classList.remove('scrollbar-grabbing')
  }

  private readonly move = (event: PointerEvent) => {
    const { start } = this
    if (start === null || !this.lenis) return
    event.preventDefault()
    const { innerHeight, thumbHeight } = this.heights
    const most = this.lenis.limit + innerHeight + thumbHeight + start
    const scroll = mapRange(0, innerHeight, event.clientY - start, 0, most)
    this.lenis.scrollTo(scroll, { lerp: 0.2 })
  }
}

function useThumbDrag(
  thumbRef: RefObject<HTMLElement | null>,
  { innerHeight, thumbHeight }: Heights
) {
  const lenis = useLenis()

  useEffect(() => {
    if (!thumbRef.current) return
    const heights = { innerHeight, thumbHeight }
    const drag = new ThumbDrag(thumbRef.current, lenis, heights)
    return () => drag.end()
  }, [thumbRef, lenis, innerHeight, thumbHeight])
}

export function Scrollbar() {
  const thumbRef = useRef<HTMLDivElement>(null)
  const [innerMeasureRef, { height: innerHeight = 0 }] = useRect()
  const [thumbMeasureRef, { height: thumbHeight = 0 }] = useRect()

  useLenis(
    ({ scroll, limit }) => {
      if (!thumbRef.current) return
      const top = (scroll / limit) * (innerHeight - thumbHeight)
      thumbRef.current.style.transform = `translate3d(0,${top}px,0)`
    },
    [innerHeight, thumbHeight]
  )
  useThumbDrag(thumbRef, { innerHeight, thumbHeight })

  return (
    <div className={s.scrollbar}>
      <div ref={innerMeasureRef} className={s.inner}>
        <div
          className={s.thumb}
          ref={(node) => {
            if (!node) return
            thumbRef.current = node
            thumbMeasureRef(node)
          }}
        />
      </div>
    </div>
  )
}
