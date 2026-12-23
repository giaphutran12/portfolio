'use client'

import { useEffect, useRef } from 'react'
import s from './ascent.module.css'

export function Ascent() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const track = canvas?.parentElement
    if (!(canvas && track)) return
    let close: (() => void) | undefined
    let disposed = false
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        near.disconnect()
        import('./run')
          .then(({ play }) => {
            if (!disposed) close = play(track, canvas)
          })
          .catch(() => {
            track.hidden = true
          })
      },
      { rootMargin: '150% 0px' }
    )
    near.observe(track)
    return () => {
      disposed = true
      near.disconnect()
      close?.()
    }
  }, [])
  return (
    <div className={s.track} aria-hidden="true" data-ascent="">
      <canvas ref={ref} className={s.stage} />
    </div>
  )
}
