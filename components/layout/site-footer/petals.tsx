'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import s from './details.module.css'
import { countFallen, FLOORS, nextPetal, placeOf } from './fallen'
import { WIDE } from './wide'

const FALLING = 11
/** The floor is one picture of at most so many pixels across. */
const SHARPEST = 2
const WIDEST = 2048
/** How often it looks whether petals fell that nobody saw. */
const LOOKS_EVERY = 4000
/** As in details.module.css */
const SHAPE = 1.7
const ROUND = [0.8, 0.2, 0.7, 0.3] as const

const floorNow = () => FLOORS[window.matchMedia(WIDE).matches ? 'wide' : 'tall']
const now = () => performance.now() / 1000
const percent = (share: number) => `${(share * 100).toFixed(3)}%`
const spread = (i: number, by: number) => (i * by + 0.37) % 1

/** Draws petals on the floor, like the ones that fall, and forgets them. */
function floorPainter(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')
  if (!pen?.roundRect) return null
  const style = getComputedStyle(canvas)
  const paper = style.getPropertyValue('--color-paper')
  const ink = style.getPropertyValue('--color-background')

  return (petal: number) => {
    const floor = floorNow()
    if (petal >= floor.most) return
    const { x, y, size, turn, light } = placeOf(petal, floor)
    const wide = size * canvas.width
    const high = wide / SHAPE
    pen.save()
    pen.translate(x * canvas.width, y * canvas.height)
    pen.rotate(turn)
    pen.beginPath()
    pen.roundRect(
      -wide / 2,
      -high / 2,
      wide,
      high,
      ROUND.map((share) => ({ x: share * wide, y: share * high }))
    )
    pen.lineWidth = Math.max(1.2, wide * 0.13)
    pen.strokeStyle = ink
    pen.stroke()
    pen.fillStyle = paper
    pen.fill()
    const shadow = pen.createLinearGradient(-wide / 2, 0, wide / 2, high / 2)
    shadow.addColorStop(0.55, 'transparent')
    shadow.addColorStop(1, ink)
    pen.fillStyle = shadow
    pen.globalAlpha = 0.3
    pen.fill()
    pen.fillStyle = ink
    pen.globalAlpha = 1 - light
    pen.fill()
    pen.restore()
  }
}

/**
 * Petals fall around the cross and stay where they land. The longer the page is
 * open, the fuller the floor. A reload sweeps it.
 */
export function Petals() {
  const floorRef = useRef<HTMLCanvasElement>(null)
  const paintRef = useRef<((petal: number) => void) | null>(null)
  const [falling, setFalling] = useState<readonly number[]>(() => {
    countFallen(now(), floorNow())
    return Array.from({ length: FALLING }, nextPetal)
  })

  useEffect(() => {
    const canvas = floorRef.current
    const paint = canvas && floorPainter(canvas)
    if (!(canvas && paint)) return
    paintRef.current = paint
    let lying = countFallen(now(), floorNow()) - FALLING

    const lay = () => {
      const sharp = Math.min(window.devicePixelRatio, SHARPEST)
      const wide = Math.min(WIDEST, canvas.clientWidth * sharp)
      canvas.width = Math.max(1, Math.round(wide))
      canvas.height = Math.round(
        (canvas.width * canvas.clientHeight) / Math.max(1, canvas.clientWidth)
      )
      lying = countFallen(now(), floorNow()) - FALLING
      for (let petal = 0; petal < lying; petal++) paint(petal)
      console.info(`footer: ${lying} petals on the floor`)
    }
    const resizer = new ResizeObserver(lay)
    resizer.observe(canvas)

    const looks = window.setInterval(() => {
      if (canvas.closest('[data-seen]')) return
      const from = lying
      lying = countFallen(now(), floorNow())
      for (let petal = from; petal < lying; petal++) paint(petal)
    }, LOOKS_EVERY)

    return () => {
      resizer.disconnect()
      window.clearInterval(looks)
      paintRef.current = null
      canvas.width = 0
    }
  }, [])

  return (
    <div className={s.petals}>
      <canvas ref={floorRef} />
      {falling.map((petal, i) => {
        const { x, y, size, turn, light } = placeOf(petal, floorNow())
        const pace = 9 + spread(i, 0.755) * 7
        return (
          <div
            key={spread(i, 0.618)}
            onAnimationIteration={({ animationName }) => {
              /** It lies there now: the floor takes it over, and it may go. */
              if (animationName.includes('lie')) paintRef.current?.(petal)
              else setFalling((all) => all.with(i, nextPetal()))
            }}
            style={
              {
                left: percent(x),
                top: percent(y),
                width: percent(size),
                '--turn': `${turn.toFixed(2)}rad`,
                '--dark': percent(1 - light),
                '--pace': `${pace.toFixed(2)}s`,
                '--late': `${(-pace * spread(i, 0.271)).toFixed(2)}s`,
                '--side': spread(i, 0.89) > 0.5 ? 1 : -1,
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
}
