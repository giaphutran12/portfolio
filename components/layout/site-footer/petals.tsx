'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import s from './details.module.css'
import { countFallen, FLOORS, nextPetal, placeOf, SHAPES } from './fallen'
import { WIDE } from './wide'

const FALLING = 11
/** The floor is one picture of at most so many pixels across. */
const SHARPEST = 2
const WIDEST = 2048
/** How often it looks whether petals fell that nobody saw. */
const LOOKS_EVERY = 4000
/** The ink line, in half petals, and how dark the curled edge is. */
const LINE = 0.24
const CURL = 0.62

const floorNow = () => FLOORS[window.matchMedia(WIDE).matches ? 'wide' : 'tall']
const now = () => performance.now() / 1000
const percent = (share: number) => `${(share * 100).toFixed(3)}%`
const spread = (i: number, by: number) => (i * by + 0.37) % 1

/** Draws petals on the floor, like the ones that fall, and forgets them. */
function floorPainter(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const looks = SHAPES.map(({ whole, curl }) => ({
    whole: new Path2D(whole),
    curl: new Path2D(curl),
  }))
  const style = getComputedStyle(canvas)
  const paper = style.getPropertyValue('--color-paper')
  const ink = style.getPropertyValue('--color-background')

  return (petal: number) => {
    const floor = floorNow()
    if (petal >= floor.most) return
    const { x, y, size, turn, shape, light } = placeOf(petal, floor)
    const look = looks[shape] ?? looks[0]
    if (!look) return
    const half = (size * canvas.width) / 2
    pen.save()
    pen.translate(x * canvas.width, y * canvas.height)
    pen.rotate(turn)
    pen.scale(half, half)
    pen.lineWidth = Math.max(LINE, 1.3 / half)
    pen.strokeStyle = ink
    pen.stroke(look.whole)
    pen.fillStyle = paper
    pen.fill(look.whole)
    pen.fillStyle = ink
    pen.globalAlpha = CURL
    pen.fill(look.curl)
    pen.globalAlpha = 1 - light
    pen.fill(look.whole)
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
        const { x, y, size, turn, shape, light } = placeOf(petal, floorNow())
        const { whole, curl } = SHAPES[shape] ?? SHAPES[0]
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
                '--pace': `${pace.toFixed(2)}s`,
                '--late': `${(-pace * spread(i, 0.271)).toFixed(2)}s`,
                '--side': spread(i, 0.89) > 0.5 ? 1 : -1,
              } as CSSProperties
            }
          >
            <svg viewBox="-1 -0.6 2 1.2" aria-hidden="true">
              <path d={whole} strokeWidth={LINE} />
              <path d={curl} opacity={CURL} />
              <path d={whole} opacity={1 - light} />
            </svg>
          </div>
        )
      })}
    </div>
  )
}
