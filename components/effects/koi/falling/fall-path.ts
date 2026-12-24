import { ropeAt } from '@/components/effects/koi/body/growth'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import {
  averaged,
  DEPTH,
  type Draft,
  FULL_UNIT,
  isPosed,
  LEG_SPOTS,
  type Place,
  trackRows,
} from './fall-drawing'

/** Size by distance at the start of the coil, and on all of the way there. */
const FAR = 0.3

/** A place of the track once it is measured. */
interface TrackPlace extends Place, Draft {
  /** Turn of the head when it is here. */
  face: number
  /** Distance ridden, in pixels of something near the eye. */
  distance: number
}

const PARTS = ['x', 'y', 'z', 'roll', 'perspective', 'faded'] as const

export const newPlace = (): Place => ({
  x: 0,
  y: 0,
  z: 0,
  roll: 0,
  perspective: 1,
  faded: 0,
})

/**
 * The one track. It climbs the water in long bends, turns over the top, runs
 * on, and goes through every place the finished dragon lies on, tail first.
 * The head rides it, and the body is always the piece of track behind the
 * head. There is nothing else it could be, so there is always one rope.
 */
export class FallPath {
  /** Index of the tip of the tail and of the neck in the finished pose. */
  private readonly tip: number
  private readonly neck: number
  private readonly places: readonly TrackPlace[]

  constructor() {
    const rows = trackRows()
    this.tip = rows.findIndex(isPosed)
    this.neck = rows.findLastIndex(isPosed) + 1
    this.places = rows.map((row) => ({
      ...row,
      z: row.z * DEPTH,
      perspective: FAR,
      face: row.roll,
      distance: 0,
    }))
    this.turnFace()
    this.measure()
  }

  /** The rest of the work, in small slices. */
  *finish(): Generator<void> {
    for (let round = 0; round < 9; round++) {
      this.sizeByDistance()
      yield
    }
  }

  /** Share of the finished body between the neck and a place. */
  private shareAt({ distance }: TrackPlace): number {
    return (this.neckDistance - distance) / this.finishedDistance
  }

  /** Size by distance that gives the body the width of the drawing here. */
  private drawnPerspective(place: TrackPlace): number {
    if (!isPosed(place)) return place.perspective
    const width = FULL_UNIT * Math.max(0.05, ropeAt(this.shareAt(place)))
    return clamp(place.half / width, 0.16, 1)
  }

  private sizeByDistance() {
    const { neck, places, tip } = this
    const sizes = places.map((place) => this.drawnPerspective(place))
    const [first = FAR, last = 1] = [sizes[tip], sizes[neck]]
    const joined = sizes.map((size, i) => {
      if (i < tip) return mix(FAR, first, rise(tip - 60, tip, i))
      if (i > neck) return mix(last, last * 1.16, rise(neck, neck + 260, i))
      return size
    })
    for (const [i, size] of averaged(joined, () => 24).entries()) {
      this.at(i).perspective = size
    }
    this.measure()
  }

  /**
   * The head follows the body until the last bend. There it goes over its
   * back, so nobody ever sees it from below.
   */
  private turnFace() {
    const from = this.nearest(1240, 1052)
    const to = this.nearest(1300, 505)
    const start = this.at(from).roll
    for (const [i, place] of this.places.entries()) {
      if (i < from) continue
      const upright = this.at(Math.max(i, to)).roll + Math.PI * 2
      place.face = mix(start, upright, rise(from, to, i))
    }
  }

  private measure() {
    for (const [i, place] of this.places.entries()) {
      const last = this.at(Math.max(0, i - 1))
      const gap = Math.hypot(place.x - last.x, place.y - last.y)
      const perspective = (place.perspective + last.perspective) / 2
      place.distance = last.distance + gap / perspective
    }
  }

  private at(i: number): TrackPlace {
    return this.places[i] as TrackPlace
  }

  /** A value between two places. */
  private valueAt(index: number, part: keyof TrackPlace): number {
    const i = Math.min(this.places.length - 2, Math.floor(index))
    return mix(this.at(i)[part], this.at(i + 1)[part], index - i)
  }

  /** Index of the place at a distance ridden, with the share to the next. */
  private indexAt(distance: number): number {
    let low = 0
    let high = this.places.length - 1
    while (high - low > 1) {
      const half = (low + high) >> 1
      if (this.at(half).distance <= distance) low = half
      else high = half
    }
    const start = this.at(low).distance
    const gap = this.at(high).distance - start || 1
    return low + clamp((distance - start) / gap)
  }

  read(distance: number, into: Place = newPlace()): Place {
    const index = this.indexAt(distance)
    for (const part of PARTS) into[part] = this.valueAt(index, part)
    return into
  }

  /** Turn of the head when it is here. */
  faceAt(distance: number): number {
    return this.valueAt(this.indexAt(distance), 'face')
  }

  /** Distance ridden at a share of the way through the pose, on the sheet. */
  coilAt(share: number): number {
    const index = mix(this.tip, this.neck, clamp(share))
    return this.valueAt(index, 'distance')
  }

  get neckDistance() {
    return this.at(this.neck).distance
  }

  get tipDistance() {
    return this.at(this.tip).distance
  }

  private get finishedDistance() {
    return this.neckDistance - this.tipDistance
  }

  /** Length of the finished body, in units. */
  get length() {
    return this.finishedDistance / FULL_UNIT
  }

  /** Distance ridden to the place on the climb at this height. */
  climbTo(height: number): number {
    return this.places.find(({ y }) => y <= height)?.distance ?? 0
  }

  /** The place of the finished pose nearest to a spot on the sheet. */
  private nearest(x: number, y: number): number {
    const posed = this.places.slice(this.tip, this.neck + 1)
    const gaps = posed.map((place) => Math.hypot(place.x - x, place.y - y))
    return this.tip + gaps.indexOf(Math.min(...gaps))
  }

  /** Where the four legs sit, as shares of the body from the neck. */
  seats(): number[] {
    return LEG_SPOTS.map(([x, y]) => this.shareAt(this.at(this.nearest(x, y))))
  }
}
