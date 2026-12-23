import type { CSSProperties } from 'react'
import s from './details.module.css'

/** A box on a drawing, in shares of its width and height. */
interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** The cloth up to its pole, on the wide drawing and on the tall one. */
const CLOTH: Record<'wide' | 'tall', Box> = {
  wide: { left: 0.003, top: 0.08, width: 0.085, height: 0.3 },
  tall: { left: 0.142, top: 0.495, width: 0.116, height: 0.13 },
}
const STRIPS = 18
/** Seconds for one wave, and how many waves the cloth holds. */
const WAVE = 2.8
const WAVES = 1.1

const percent = (share: number) => `${(share * 100).toFixed(3)}%`

/** Which piece of the drawing a strip shows. */
function pieceOf({ left, top, width, height }: Box, strip: number) {
  const wide = width / STRIPS
  const from = left + strip * wide
  return {
    size: `${percent(1 / wide)} ${percent(1 / height)}`,
    at: `${percent(from / (1 - wide))} ${percent(top / (1 - height))}`,
  }
}

/**
 * The flag in the wind: the same drawing again in narrow strips, and a wave
 * runs through them from the pole to the loose end. It lies in every shade.
 */
export function Flag() {
  return (
    <div className={s.flag}>
      {Array.from({ length: STRIPS }, (_, strip) => {
        const loose = 1 - (strip + 0.5) / STRIPS
        const wide = pieceOf(CLOTH.wide, strip)
        const tall = pieceOf(CLOTH.tall, strip)
        const late = loose * WAVES * WAVE - WAVE * 4
        return (
          <div
            key={wide.at}
            className={s.strip}
            style={
              {
                left: percent(strip / STRIPS),
                '--strips': STRIPS,
                '--wave': `${WAVE}s`,
                '--late': `${late.toFixed(3)}s`,
                '--sway': `${(loose ** 1.4 * 2.6).toFixed(3)}%`,
                '--lean': `${(loose ** 1.4 * 17).toFixed(2)}deg`,
                '--wide-size': wide.size,
                '--wide-at': wide.at,
                '--tall-size': tall.size,
                '--tall-at': tall.at,
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
}

/** The light that crosses the silver mask now and then. */
export function Glint() {
  return (
    <div className={s.mask}>
      <div className={s.glint} />
    </div>
  )
}

/** Even, but without a pattern: every number far from the one before it. */
const spread = (i: number, by: number) => (i * by + 0.37) % 1

const KINDS = { petals: 11, dust: 16, motes: 14 } as const

/** Petals that fall, dust that drifts over the sand, or motes in the light. */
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
