'use client'

import { type CSSProperties, useEffect, useRef } from 'react'
import s from './details.module.css'
import { flagPainter, type Hang } from './flag-paint'
import type { Color, Painter, Tones } from './gl'
import { sandPainter } from './sand-paint'

/** Below this width the drawings stand tall, as in scene.module.css. */
export const WIDE = '(width >= 600px)'
const SHARPEST = 2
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
    const share = layer ? Number(getComputedStyle(layer).opacity) : 0
    ink = blend(ink, TONES[shade].ink, share)
    paper = blend(paper, TONES[shade].paper, share)
    shades = blend(shades, shade === 'night' ? [0, 1, 0] : [0, 0, 1], share)
  }
  return { ink, paper, shades }
}

/**
 * Draws on a canvas that lies on a picture, whatever the size of that, and only
 * while somebody looks. Without WebGL, or with reduced motion, the drawing
 * stays as it was.
 */
function Painted({
  className,
  painterOn,
}: {
  className: string | undefined
  painterOn: (canvas: HTMLCanvasElement) => Painter | null
}) {
  const holderRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const holder = holderRef.current
    const picture = holder?.closest<HTMLElement>('[data-scene]')
    if (!(holder && picture)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    /** A new canvas each time: one that was let go cannot be drawn on again. */
    const canvas = document.createElement('canvas')
    const painter = painterOn(canvas)
    if (!painter) {
      console.info('footer: no WebGL here, the drawing stays still')
      return
    }
    holder.append(canvas)

    const fit = () => {
      const sharp = Math.min(window.devicePixelRatio, SHARPEST)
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
      if (picture.dataset.painted && !picture.closest('[data-seen]')) return
      if (painter.draw(seconds, tonesOf(picture))) {
        picture.dataset.painted = 'true'
      }
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      resizer.disconnect()
      painter.end()
      canvas.remove()
      delete picture.dataset.painted
    }
  }, [painterOn])

  return <div ref={holderRef} className={className} />
}

/** The pole beside the box of the flag, on the wide drawing and the tall one. */
const HANGS: Record<'wide' | 'tall', Hang> = {
  wide: { x: 226 / 430, y: 80 / 430, height: 256 / 430 },
  tall: { x: 212 / 320, y: 71 / 320, height: 172 / 320 },
}

const hang = () => HANGS[window.matchMedia(WIDE).matches ? 'wide' : 'tall']
const flagOn = (canvas: HTMLCanvasElement) => flagPainter(canvas, hang)

/** The flag of Jerusalem, as cloth in the wind. */
export const Flag = () => <Painted className={s.flag} painterOn={flagOn} />

/** The sky behind the flag, over the one that was drawn there. */
export function Sky({ shade }: { shade: string }) {
  return (
    <div
      className={s.sky}
      style={
        {
          '--wide': `url("/footer/sky-${shade}.webp")`,
          '--tall': `url("/footer/sky-${shade}-tall.webp")`,
        } as CSSProperties
      }
    />
  )
}

/** Sand that the wind drives over the ground between the two armies. */
export const Sand = () => <Painted className={s.sand} painterOn={sandPainter} />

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

const KINDS = { petals: 11, motes: 14 } as const

/** Petals that fall, or motes in the light. */
export function Flecks({ kind }: { kind: keyof typeof KINDS }) {
  return (
    <div className={s[kind]}>
      {Array.from({ length: KINDS[kind] }, (_, i) => {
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
