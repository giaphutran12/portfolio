'use client'

import { type CSSProperties, useEffect, useRef } from 'react'
import s from './details.module.css'
import { dustPainter } from './dust-paint'
import { flagPainter, type Hang } from './flag-paint'
import type { Color, Painter, Tones } from './gl'
import { WIDE } from './wide'

const LONGEST_TICK = 0.05

/** Dark and light of the drawings in the dark, the blue hour and the gold. */
const TONES: Record<'black' | 'night' | 'gold', Omit<Tones, 'shades'>> = {
  black: { ink: [0.12, 0.1, 0.07], paper: [0.88, 0.85, 0.8] },
  night: { ink: [0.08, 0.1, 0.12], paper: [0.86, 0.86, 0.84] },
  gold: { ink: [0.12, 0.07, 0.01], paper: [0.92, 0.87, 0.78] },
}

const blend = (a: Color, b: Color, share: number): Color => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
]

/** The colours of the picture right now, while one shade fades into the next. */
function tonesOf(picture: Element): Tones {
  let { ink, paper } = TONES.black
  let shades: Color = [1, 0, 0]
  for (const shade of ['night', 'gold'] as const) {
    const layer = picture.querySelector(`[data-shade="${shade}"]`)
    if (!layer) continue
    const { display, opacity } = getComputedStyle(layer)
    const share = display === 'none' ? 0 : Number(opacity)
    ink = blend(ink, TONES[shade].ink, share)
    paper = blend(paper, TONES[shade].paper, share)
    shades = blend(shades, shade === 'night' ? [0, 1, 0] : [0, 0, 1], share)
  }
  return { ink, paper, shades }
}

/**
 * Draws on a canvas that lies on a picture, whatever the size of that, and only
 * while somebody looks. Without WebGL the holder is marked as still. With
 * reduced motion nothing is drawn, or one calm picture if `hasCalm`.
 */
function Painted({
  className,
  painterOn,
  sharpest = 2,
  hasCalm = false,
}: {
  className: string | undefined
  painterOn: (canvas: HTMLCanvasElement) => Painter | null
  sharpest?: number
  hasCalm?: boolean
}) {
  const holderRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const holder = holderRef.current
    const picture = holder?.closest<HTMLElement>('[data-scene]')
    if (!(holder && picture)) return
    const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (isCalm && !hasCalm) return

    /** A new canvas each time: one that was let go cannot be drawn on again. */
    const canvas = document.createElement('canvas')
    const painter = painterOn(canvas)
    if (!painter) {
      console.info('footer: no WebGL here, the drawing stays still')
      holder.dataset.still = 'true'
      return
    }
    holder.append(canvas)

    /** A canvas that changes its size is empty, also while nobody looks. */
    let isEmpty = true
    const fit = () => {
      isEmpty = true
      const sharp = Math.min(window.devicePixelRatio, sharpest)
      canvas.width = Math.max(1, Math.round(holder.clientWidth * sharp))
      canvas.height = Math.max(1, Math.round(holder.clientHeight * sharp))
    }
    const resizer = new ResizeObserver(fit)
    resizer.observe(holder)
    fit()

    let frame = 0
    let last = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const seconds = Math.min((now - last) / 1000, LONGEST_TICK)
      last = now
      const isMoving = !isCalm && picture.closest('[data-seen]')
      if (!(isEmpty || isMoving)) return
      if (painter.draw(isCalm ? 0 : seconds, tonesOf(picture))) isEmpty = false
    }
    frame = requestAnimationFrame(tick)

    const giveUp = () => {
      console.warn('footer: WebGL is gone, the drawing stands still')
      cancelAnimationFrame(frame)
      canvas.remove()
      holder.dataset.still = 'true'
    }
    canvas.addEventListener('webglcontextlost', giveUp)

    return () => {
      cancelAnimationFrame(frame)
      resizer.disconnect()
      canvas.removeEventListener('webglcontextlost', giveUp)
      painter.end()
      canvas.remove()
      delete holder.dataset.still
    }
  }, [painterOn, sharpest, hasCalm])

  return <div ref={holderRef} className={className} />
}

/** The pole beside the box of the flag, on the wide drawing and the tall one. */
const HANGS: Record<'wide' | 'tall', Hang> = {
  wide: { x: 226 / 400, y: 40 / 400, height: 256 / 400 },
  tall: { x: 211 / 270, y: 29 / 270, height: 172 / 270 },
}

const hang = () => HANGS[window.matchMedia(WIDE).matches ? 'wide' : 'tall']
const flagOn = (canvas: HTMLCanvasElement) => flagPainter(canvas, hang)

/** The flag of Jerusalem, as cloth in the wind. */
export const Flag = () => (
  <Painted className={s.flag} painterOn={flagOn} sharpest={3} hasCalm />
)

/** Dust that gusts lift from the ground between the two armies. */
export const Dust = () => <Painted className={s.dust} painterOn={dustPainter} />

/** One tiny spark on the silver mask, now and then. */
export const Glint = () => <div className={s.glint} />

/** The one lit window of the castle: a candle behind it swells and sinks. */
export function Window() {
  return (
    <>
      <div className={s.halo} />
      <div className={s.shutter} />
    </>
  )
}

const percent = (share: number) => `${(share * 100).toFixed(3)}%`

/** Even, but without a pattern: every number far from the one before it. */
const spread = (i: number, by: number) => (i * by + 0.37) % 1

const MOTES = 14

/** Motes in the light. */
export function Motes() {
  return (
    <div className={s.motes}>
      {Array.from({ length: MOTES }, (_, i) => {
        const pace = 9 + spread(i, 0.755) * 7
        return (
          <div
            key={spread(i, 0.618)}
            style={
              {
                left: percent(spread(i, 0.618)),
                top: percent(spread(i, 0.414)),
                '--pace': `${pace.toFixed(2)}s`,
                '--late': `${(-pace * spread(i, 0.271)).toFixed(2)}s`,
                '--size': (0.6 + spread(i, 0.53) * 0.6).toFixed(2),
                '--side': spread(i, 0.89) > 0.5 ? 1 : -1,
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
}
