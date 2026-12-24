import { directionAlong } from '@/components/effects/koi/body/along-line'
import type {
  AnimalBody,
  Bearing,
  SpinePoint,
} from '@/components/effects/koi/body/animal-body'
import { SPINE_POINTS } from '@/components/effects/koi/body/animal-body'
import { KOI, ropeAt } from '@/components/effects/koi/body/growth'
import { type Hold, LEGS, Leg } from '@/components/effects/koi/body/leg'
import type { Shot } from '@/components/effects/koi/shared/camera-shot'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import { inWindow, planShots, shotBetween } from './fall-camera'
import { DEPTH, FULL_UNIT, type Place } from './fall-drawing'
import { FallPath, newPlace } from './fall-path'
import {
  ease,
  effortAt,
  evenAt,
  growthAt,
  headDistanceAt,
  koiSizeAt,
  lengthAt,
  partOf,
  thicknessAt,
  through,
  unitAt,
} from './fall-story'
import {
  type BodyBefore,
  comesAlongRail,
  landingsAlongRail,
  RailJoin,
} from './rail-join'

/** The water of the fall, in half widths of the body a second. */
const FALLING = 0.45
/** The neck takes up the difference between head and body in this share. */
const NECK = 0.05

/** A slow wave through the body that holds its pose, in half widths. */
const BREATH = { high: 0.13, pace: 1.15, waves: 11 }

/** The body of the finished pose where a leg grows. */
function holdOn(rail: FallPath, share: number): Hold {
  const end = rail.neckDistance
  const whole = end - rail.tipDistance
  const here = rail.read(end - share * whole)
  const ahead = rail.read(end - share * whole + 12)
  const back = rail.read(end - share * whole - 12)
  const dx = ahead.x - back.x
  const dy = ahead.y - back.y
  const size = Math.hypot(dx, dy) || 1
  const [ax, ay] = [dx / size, dy / size]
  const cos = Math.cos(here.roll)
  const sin = Math.sin(here.roll)
  return {
    /** The hips were measured on the drawing, with its own depth. */
    at: [here.x, here.y, here.z / DEPTH],
    back: [-ax, -ay, 0],
    up: [-ay * sin, ax * sin, cos],
    side: [ay * cos, -ax * cos, sin],
    half: FULL_UNIT * here.perspective * ropeAt(share),
  }
}

/** The rail and the four legs that belong on it. */
export interface DragonRig {
  fallPath: FallPath
  seats: readonly number[]
  legs: readonly Leg[]
}

const legsOn = (fallPath: FallPath): DragonRig => {
  const seats = fallPath.seats()
  const legs = LEGS.map(
    (plan, i) => new Leg(plan, i, holdOn(fallPath, seats[i] ?? 0))
  )
  return { fallPath, seats, legs }
}

/** Made once for a page. All at once, for tests and the bench. */
export function makeDragonRig(): DragonRig {
  const rail = new FallPath()
  for (const _ of rail.finish());
  return legsOn(rail)
}

/** The same in small slices, with time for the page in between. */
export async function openDragonRig(
  breathe: () => Promise<void>
): Promise<DragonRig> {
  const rail = new FallPath()
  await breathe()
  for (const _ of rail.finish()) await breathe()
  return legsOn(rail)
}

/** How the head is held against the neck: to the eye, and up. */
const YAW = [
  [0.3, 0],
  [0.5, 0.2],
  [0.86, 0.72],
  [0.94, 0.72],
  [1, 0.3],
] as const
const NOD = [
  [0.3, 0],
  [0.5, 0.2],
  [0.88, 0.66],
  [0.94, 0.66],
  [1, 0.3],
] as const

/**
 * The fall, the change, the coil, the pose and the way out, all from one
 * number: how far the reader has scrolled. The head rides the rail; each part
 * of the body lies where the head has been.
 */
export class FallScene {
  readonly fallPath: FallPath
  readonly animalBody: AnimalBody
  shot: Shot = { x: 0, y: 0, zoom: 1 }
  private shots: Shot[] = []
  window = { width: 1, height: 1 }
  readonly place = newPlace()
  private join: RailJoin | null = null
  private top = 0
  private isNew = false
  /** How big he has eaten himself, 1 for a hungry one. */
  size = 1
  /** 1 once the reader has let him rest for a moment, 0 while he moves on. */
  private rest = 0
  /** Where the story is. */
  private now = 0
  /** For the bench: holds the head at these angles instead. */
  held: { yaw: number; nod: number; size?: number } | null = null

  constructor(rail: FallPath, figure: AnimalBody) {
    this.fallPath = rail
    this.animalBody = figure
  }

  /** Plans the camera for a window of this size. */
  planCamera(width: number, height: number) {
    this.window = { width, height }
    this.shots = planShots(this.fallPath, this.window)
  }

  /** It comes from its own swimming or flying: take it over where it is. */
  take(at: number, top: number, isFar = false) {
    this.isNew = !isFar
    if (isFar) {
      this.join = null
      this.animalBody.settle()
    }
    this.shot = this.shotAt(at)
    this.top = top
  }

  /** A place of the rail as it lies on the page. */
  private placeOnPage(
    distance: number,
    shot = this.shot,
    top = this.top
  ): Place {
    const place = this.fallPath.read(distance)
    const { x, y } = inWindow(place, shot, this.window)
    return { ...place, x, y: y + top, z: place.z * shot.zoom }
  }

  /** `AnimalBody.scale` for a unit of the body that is so many pixels big. */
  private scaleFor(unitPx: number): number {
    return unitPx / (KOI.unit * this.animalBody.size)
  }

  /** Where the koi waits for the scene to begin, in pixels of the window. */
  get start(): { x: number; y: number; scale: number } {
    const shot = this.shotAt(0)
    const unit = unitAt(0)
    const neck = headDistanceAt(this.fallPath, 0) - unit * 1.2
    const { x, y, perspective } = this.placeOnPage(neck, shot, 0)
    return { x, y, scale: this.scaleFor(unit * perspective * shot.zoom) }
  }

  /** The way along the rail to where it lies at the end, for flying home. */
  pointsHome(top: number): Place[] {
    const shot = this.shotAt(1)
    const head = headDistanceAt(this.fallPath, 1)
    const long = lengthAt(this.fallPath, 1) * unitAt(1)
    return Array.from({ length: 131 }, (_, i) =>
      this.placeOnPage(head - long + (i / 130) * long, shot, top)
    )
  }

  /** Its size at the end of the scene, as `AnimalBody.scale`. */
  get lastScale() {
    return this.scaleFor(unitAt(1) * this.shotAt(1).zoom)
  }

  shotAt(at: number): Shot {
    return shotBetween(this.shots, at) ?? this.shot
  }

  /**
   * Lays the animal on the rail for a place in the story. `top` is the page
   * pixel at the top of the window.
   */
  pose(
    at: number,
    seconds: number,
    { top, look = { x: 0, y: 0 } }: { top: number; look?: Point }
  ) {
    this.goTo(at, seconds)
    this.moveCamera(seconds, top)
    const before = this.isNew ? this.bodyBefore() : null
    this.grow()
    this.layOnRail()
    this.breathe()
    if (before) this.beginJoin(before)
    const turn = this.stepJoin()
    this.animalBody.follow(seconds, this.bearing(turn, look))
  }

  private goTo(at: number, seconds: number) {
    const isMoving = Math.abs(at - this.now) > 1e-5
    this.now = at
    this.rest = clamp(this.rest + seconds * (isMoving ? -4 : 0.7))
    this.join?.grow(seconds)
  }

  /** Everything soft moves along with the picture, without a shake. */
  private moveCamera(seconds: number, top: number) {
    const { animalBody, shot: last, window: view } = this
    const shot = this.shotAt(this.now)
    const by = shot.zoom / last.zoom
    const { x, y } = inWindow(last, shot, view)
    if (seconds > 0) {
      animalBody.carry(
        by,
        x - (view.width / 2) * by,
        top + y - (this.top + view.height / 2) * by
      )
    }
    this.top = top
    this.shot = shot
    animalBody.windField.over({ ...view, top })
  }

  private bodyBefore(): BodyBefore {
    const { spine, scale, head } = this.animalBody
    return {
      spine: spine.map((spot) => ({ ...spot })),
      scale,
      ahead: head.frame.ahead,
    }
  }

  private get headDistance() {
    return headDistanceAt(this.fallPath, this.now)
  }

  /** One unit of the body, in pixels of the sheet near the eye. */
  private get unit() {
    return unitAt(this.now) * koiSizeAt(this.size, this.now)
  }

  private get heading() {
    const neck = this.fallPath.read(this.headDistance)
    const nose = this.fallPath.read(this.headDistance + this.unit * 0.9)
    return Math.atan2(nose.y - neck.y, nose.x - neck.x)
  }

  private grow() {
    const { animalBody, now } = this
    animalBody.growth = growthAt(this.fallPath, now)
    animalBody.thickness = thicknessAt(this.size, now)
    animalBody.scale = this.scaleFor(this.unit * this.shot.zoom)
  }

  private layOnRail() {
    const { fallPath, headDistance, join, now } = this
    const { growth, spine } = this.animalBody
    const long = growth.length * this.unit
    const face = fallPath.faceAt(headDistance)
    /** The far loop dries out only once the near coil has closed over it. */
    const drying = mix(0.35, 1.3, rise(0.82, 0.9, now))
    for (const [i, spot] of spine.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const behind = join?.behindAt(i, share * long, now) ?? share * long
      const { roll, faded, ...place } = this.placeOnPage(headDistance - behind)
      Object.assign(spot, place)
      spot.roll = mix(roll, face, rise(NECK, 0.004, share)) * growth.side
      spot.faded = faded * drying
    }
    fillOut(spine, evenAt(now))
  }

  private bearing(turn: number, look: Point): Bearing {
    const { now: at, fallPath, animalBody } = this
    const { side, skull } = animalBody.growth
    const effort = effortAt(at)
    /** 1 when the back of the head is up or down on the screen, 0 toward us. */
    const sideways = Math.sin(fallPath.faceAt(this.headDistance)) ** 3
    return {
      heading: this.heading + turn,
      lift: 0,
      jaw: mix(0.1, 1, partOf(at, 'jaw')) * rise(0.1, 0.4, skull),
      spread: mix(1, 0.7, effort),
      steer: 0,
      flow: FALLING * rise(0.47, 0.34, at),
      wind: rise(0.38, 0.52, at),
      pace: clamp(effort),
      rush: mix(0.25, 0.7, effort) * rise(0.93, 0.86, at),
      look: this.held ?? {
        yaw: (through(YAW, at) + look.x * 0.12) * side * sideways,
        nod: (through(NOD, at) + look.y * 0.08) * Math.abs(sideways),
      },
    }
  }

  /** The finished dragon is never quite still. The head keeps its place. */
  private breathe() {
    const { animalBody, now } = this
    const { spine, clock, unit } = animalBody
    const high =
      BREATH.high *
      unit *
      ease(this.rest) *
      rise(0.72, 0.88, now) *
      rise(0.995, 0.95, now)
    if (high <= 0) return
    const ways = spine.map((_, i) => directionAlong(spine, i))
    for (const [i, spot] of spine.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const by =
        high *
        rise(0.02, 0.2, share) *
        Math.sin(clock * BREATH.pace - share * BREATH.waves)
      spot.x -= (ways[i]?.y ?? 0) * by
      spot.y += (ways[i]?.x ?? 0) * by
    }
  }

  private beginJoin(before: BodyBefore) {
    const { animalBody, headDistance: head, heading, now, fallPath } = this
    const end = headDistanceAt(fallPath, 1)
    const gap = (animalBody.growth.length * this.unit) / (SPINE_POINTS - 1)
    const landings = comesAlongRail(now)
      ? landingsAlongRail(before.spine, { head, end, gap }, (distance) =>
          this.placeOnPage(distance)
        )
      : null
    this.isNew = false
    this.join = new RailJoin(before, animalBody, { head, heading, landings })
  }

  /** Brings it onto the rail. Returns how far the head is still turned. */
  private stepJoin(): number {
    const { join, animalBody } = this
    if (!join) return 0
    const left = join.leftAt(this.now)
    join.pull(animalBody.spine, left)
    if (left > 0) animalBody.easeTip(left)
    else this.join = null
    return join.turn * left
  }

  /** How far the head still had to go when it came onto the rail, in pixels. */
  get headOff(): number {
    const { perspective } = this.fallPath.read(this.headDistance)
    return this.join?.headOffPx(2.4 * perspective * this.shot.zoom) ?? 0
  }
}

/** Far parts are drawn thicker than they would look, up to as thick as near ones. */
function fillOut(line: readonly SpinePoint[], share: number) {
  const nearest = Math.max(...line.map(({ perspective }) => perspective))
  for (const spot of line) spot.heft = (nearest / spot.perspective) ** share
}
