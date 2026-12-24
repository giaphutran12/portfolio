import type { CSSProperties } from 'react'
import s from './details.module.css'
import { dustPainter } from './dust-paint'
import { flagPainter, type Hang } from './flag-paint'
import { Painted } from './painted'
import { type Shape, shapeNow } from './screen'

/** The pole beside the box of the flag, on the wide drawing and the tall one. */
const HANGS: Record<Shape, Hang> = {
  wide: { x: 226 / 400, y: 40 / 400, height: 256 / 400 },
  tall: { x: 211 / 270, y: 29 / 270, height: 172 / 270 },
}

const hang = () => HANGS[shapeNow()]
const flagOn = (canvas: HTMLCanvasElement) => flagPainter(canvas, hang)

/** The flag of Jerusalem, as cloth in the wind. */
export const Flag = () => (
  <Painted className={s.flag} painterOn={flagOn} sharpest={3} hasCalm />
)

const dustOn = (canvas: HTMLCanvasElement) => dustPainter(canvas, Math.random)

/** Dust that gusts lift from the ground between the two armies. */
export const Dust = () => <Painted className={s.dust} painterOn={dustOn} />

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
