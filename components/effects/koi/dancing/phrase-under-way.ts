import type { Flight } from '@/components/effects/koi/flying/flight'
import { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import { rise } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import type { Phrase } from './phrase'
import { BRAKES_PER_SECOND, type Gesture, type LaidStroke } from './strokes'

export class PhraseUnderWay {
  readonly name: string
  readonly path: SmoothPath
  private readonly strokes: readonly LaidStroke[]
  private readonly startsPx: readonly number[]
  private riddenPx = 0

  constructor({ move, strokes }: Phrase, flight: Flight) {
    this.name = move.name
    this.strokes = strokes
    this.path = sinkingPath(flight, strokes)
    this.startsPx = startsAlong(strokes, this.path.length)
  }

  ride(share: number) {
    this.riddenPx = share * this.path.length
  }

  isOver(stepPx: number): boolean {
    return this.path.length - this.riddenPx < stepPx
  }

  get gesture(): Gesture | undefined {
    return this.strokes[this.now]?.gesture
  }

  get isCalm(): boolean {
    const stroke = this.strokes[this.now]
    return stroke?.isStraight === true && stroke.rolls === 0
  }

  get rolled(): number {
    const before = this.strokes
      .slice(0, this.now)
      .reduce((sum, { rolls }) => sum + rolls, 0)
    const from = this.startsPx[this.now] ?? 0
    const to = this.startsPx[this.now + 1] ?? this.path.length
    const rolls = this.strokes[this.now]?.rolls ?? 0
    return before + rolls * rise(from, to, this.riddenPx)
  }

  get speedPx(): number {
    const speeds = this.strokes.slice(this.now).map(({ speedPx }, i) => {
      const aheadPx = (this.startsPx[this.now + i] ?? 0) - this.riddenPx
      return speedPx + Math.max(0, aheadPx) * BRAKES_PER_SECOND
    })
    return Math.min(...speeds)
  }

  private get now(): number {
    const next = this.startsPx.findIndex((px) => px > this.riddenPx)
    return (next < 0 ? this.strokes.length : next) - 1
  }
}

function sinkingPath(
  { spot, z }: Flight,
  strokes: readonly LaidStroke[]
): SmoothPath {
  const line = strokes.flatMap(({ spots }) => spots)
  return new SmoothPath([
    spot,
    ...line.map(({ x, y }, i): Vec => [x, y, z * (1 - (i + 1) / line.length)]),
  ])
}

function startsAlong(strokes: readonly LaidStroke[], pathPx: number): number[] {
  const whole = strokes.reduce((sum, { lengthPx }) => sum + lengthPx, 0)
  let far = 0
  return strokes.map(({ lengthPx }) => {
    const start = far
    far += (lengthPx / whole) * pathPx
    return start
  })
}
