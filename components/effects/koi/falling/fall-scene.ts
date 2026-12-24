import type {
  AnimalBody,
  Bearing,
  SpinePoint,
} from '@/components/effects/koi/body/animal-body'
import { SPINE_POINTS } from '@/components/effects/koi/body/animal-body'
import { ropeAt } from '@/components/effects/koi/body/growth'
import { type Hold, LEGS, Leg } from '@/components/effects/koi/body/leg'
import type { Shot } from '@/components/effects/koi/shared/camera-shot'
import {
  clamp,
  mix,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import { DEPTH, FallPath, FULL_UNIT, type Place, SHEET } from './fall-path'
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

const SHOTS = 240
const FOOT = 2024
/** The bar of the page lies over the top of the window, in pixels. */
const HEADER = 72
/** The water of the fall, in half widths of the body a second. */
const FALLING = 0.45
/** The neck takes up the difference between head and body in this share. */
const NECK = 0.05

/** A slow wave through the body that holds its pose, in half widths. */
const BREATH = { high: 0.13, pace: 1.15, waves: 11 }

/** Seconds until it lies on the rail, after it came from somewhere else. */
const JOIN_SECONDS = 1.1

/** How far everything still is from its place on the rail. */
interface Join {
  spots: {
    x: number
    y: number
    z: number
    roll: number
    perspective: number
    /** How far behind the head it landed on the rail, if it came along it. */
    behind: number | null
  }[]
  /** How far ahead of its place on the rail the head landed. */
  ahead: number
  /** It came along the rail, and slides on it. */
  isAlong: boolean
  turn: number
  age: number
}

/** A spot on the rail, and how far along it. */
interface Landing {
  x: number
  y: number
  z: number
  far: number
}

/** How the body lies on the rail, and how the rail lies in the window. */
interface Laid {
  head: number
  long: number
  zoom: number
  toX: (x: number) => number
  toY: (y: number) => number
}

/** From here on it comes flying, along the rail. */
const ON_RAIL = 0.9
/** And here it lies on the rail as the story wants it, whatever happened. */
const RAIL_SOON = 0.6
/** Looks between two samples of the body for the nearest place. */
const FINER = 6

const newPlace = (): Place => ({
  x: 0,
  y: 0,
  z: 0,
  roll: 0,
  perspective: 1,
  faded: 0,
})

/** The body of the finished pose where a leg grows. */
function holdOn(rail: FallPath, share: number): Hold {
  const end = rail.distanceAt(rail.neck)
  const whole = end - rail.distanceAt(rail.tip)
  const here = rail.read(end - share * whole, newPlace())
  const ahead = rail.read(end - share * whole + 12, newPlace())
  const back = rail.read(end - share * whole - 12, newPlace())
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
  join: Join | null = null
  private lastTop = 0
  private isNew = false
  /** How hard it swims, 0 to 1. */
  effort = 1
  /** How big he has eaten himself, 1 for a hungry one. */
  size = 1
  /** 1 once the reader has let him rest for a moment, 0 while he moves on. */
  private rest = 0
  private lastAt = 0
  /** For the bench: holds the head at these angles instead. */
  held: { yaw: number; nod: number; size?: number } | null = null

  constructor(rail: FallPath, figure: AnimalBody) {
    this.fallPath = rail
    this.animalBody = figure
  }

  /** Plans the camera for a window of this size. */
  planCamera(width: number, height: number) {
    this.window = { width, height }
    const { fallPath, place } = this
    const raw: Shot[] = []
    for (let i = 0; i <= SHOTS; i++) {
      const at = i / SHOTS
      const unit = unitAt(at)
      const long = lengthAt(fallPath, at) * unit
      const head = headDistanceAt(fallPath, at)
      let left = Number.POSITIVE_INFINITY
      let right = Number.NEGATIVE_INFINITY
      let high = Number.POSITIVE_INFINITY
      let low = Number.NEGATIVE_INFINITY
      for (let k = -1; k <= 60; k++) {
        fallPath.read(k < 0 ? head + unit : head - (k / 60) * long, place)
        const room = unit * place.perspective * (k < 1 ? 2.3 : 1.2)
        left = Math.min(left, place.x - room)
        right = Math.max(right, place.x + room)
        high = Math.min(high, place.y - room)
        low = Math.max(low, place.y + room)
      }
      /** The foot of the fall stays in the window while he takes to it. */
      low = mix(Math.max(low, FOOT), low, ease((at - 0.05) / 0.1))
      raw.push({
        x: (left + right) / 2,
        y: (high + low) / 2,
        zoom: Math.min(
          (width * 0.9) / Math.max(1, right - left),
          (height * 0.84) / Math.max(1, low - high)
        ),
      })
    }
    const full = fitOf(width, height)
    const posed = raw.map((shot, i) => {
      const at = i / SHOTS
      const share = ease((at - 0.6) / 0.24) * (1 - ease((at - 0.93) / 0.07))
      return {
        x: mix(shot.x, SHEET.width / 2, share),
        y: mix(shot.y, SHEET.height / 2, share),
        zoom: shot.zoom * (full / shot.zoom) ** share,
      }
    })
    let shots = smoothed(posed, 14)
    for (let round = 0; round < 4; round++) {
      shots = smoothed(
        shots.map((shot, i) => this.withHead(shot, i / SHOTS)),
        5
      )
    }
    this.shots = shots
  }

  /** Moves a shot just enough to keep the whole head well inside. */
  private withHead(shot: Shot, at: number): Shot {
    const { fallPath, place, window: view } = this
    if (at > 0.95) return shot
    const unit = unitAt(at)
    fallPath.read(headDistanceAt(fallPath, at) + unit * 0.8, place)
    const room =
      unit * place.perspective * rise(0.28, 0.42, at) * 1.1 +
      unit * place.perspective * 1.7
    const halfX = view.width / 2 / shot.zoom - room
    const halfY = view.height / 2 / shot.zoom - room
    const header = HEADER / shot.zoom
    return {
      x: clamp(shot.x, place.x - halfX, place.x + halfX),
      y: clamp(shot.y, place.y - halfY, place.y + halfY - header),
      zoom: shot.zoom,
    }
  }

  /** It comes from its own swimming or flying: take it over where it is. */
  take(at: number, top: number, isFar = false) {
    this.isNew = !isFar
    if (isFar) {
      this.join = null
      this.animalBody.settle()
    }
    this.shot = this.shotAt(at)
    this.lastTop = top
  }

  /** Where the koi waits for the scene to begin, in pixels of the window. */
  get start(): { x: number; y: number; scale: number } {
    const { fallPath, animalBody, window: view } = this
    const shot = this.shotAt(0)
    const unit = unitAt(0)
    const spot = fallPath.read(
      headDistanceAt(fallPath, 0) - unit * 1.2,
      newPlace()
    )
    return {
      x: (spot.x - shot.x) * shot.zoom + view.width / 2,
      y: (spot.y - shot.y) * shot.zoom + view.height / 2,
      scale: (unit * spot.perspective * shot.zoom) / (60 * animalBody.size),
    }
  }

  /** The way along the rail to where it lies at the end, for flying home. */
  pointsHome(
    top: number
  ): { x: number; y: number; z: number; perspective: number }[] {
    const { fallPath, window: view } = this
    const shot = this.shotAt(1)
    const head = headDistanceAt(fallPath, 1)
    const long = lengthAt(fallPath, 1) * unitAt(1)
    return Array.from({ length: 131 }, (_, i) => {
      const spot = fallPath.read(head - long + (i / 130) * long, newPlace())
      return {
        x: (spot.x - shot.x) * shot.zoom + view.width / 2,
        y: (spot.y - shot.y) * shot.zoom + view.height / 2 + top,
        z: spot.z * shot.zoom,
        perspective: spot.perspective,
      }
    })
  }

  /** Its size at the end of the scene, as `AnimalBody.scale`. */
  get lastScale() {
    return (unitAt(1) * this.shotAt(1).zoom) / (60 * this.animalBody.size)
  }

  shotAt(at: number): Shot {
    const place = clamp(at) * SHOTS
    const i = Math.min(SHOTS - 1, Math.floor(place))
    const t = place - i
    const a = this.shots[i]
    const b = this.shots[i + 1]
    if (!(a && b)) return this.shot
    return {
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      zoom: a.zoom * (b.zoom / a.zoom) ** t,
    }
  }

  /**
   * Lays the animal on the rail for a place in the story. `top` is the page
   * pixel at the top of the window.
   */
  pose(
    at: number,
    seconds: number,
    {
      top,
      look = { x: 0, y: 0 },
    }: { top: number; look?: { x: number; y: number } }
  ) {
    const { fallPath, animalBody, place, window: view } = this
    this.effort = effortAt(at)
    const shot = this.shotAt(at)
    const last = this.shot
    const by = shot.zoom / last.zoom
    const { width, height } = view
    if (seconds > 0) {
      animalBody.carry(
        by,
        width / 2 + (last.x - shot.x) * shot.zoom - (width / 2) * by,
        top +
          height / 2 +
          (last.y - shot.y) * shot.zoom -
          (this.lastTop + height / 2) * by
      )
    }
    this.lastTop = top
    this.shot = shot
    const toX = (x: number) => (x - shot.x) * shot.zoom + width / 2
    const toY = (y: number) => (y - shot.y) * shot.zoom + height / 2 + top

    animalBody.windField.over({ width, height, top })
    this.now = at
    if (this.join) this.join.age += seconds
    const growth = growthAt(fallPath, at)
    const was = this.isNew
      ? animalBody.spine.map((spot) => ({ ...spot }))
      : null
    const wasScale = animalBody.scale
    animalBody.growth = growth
    const unit = unitAt(at) * koiSizeAt(this.size, at)
    animalBody.thickness = thicknessAt(this.size, at)
    animalBody.scale = (unit * shot.zoom) / (growth.unit * animalBody.size)
    const head = headDistanceAt(fallPath, at)
    const long = growth.length * unit
    const side = growth.side
    const face = fallPath.faceAt(head)
    /** The far loop dries out only once the near coil has closed over it. */
    const drying = mix(0.35, 1.3, rise(0.82, 0.9, at))
    for (const [i, spot] of animalBody.spine.entries()) {
      const behind = this.behindOf(i, (i / (SPINE_POINTS - 1)) * long)
      fallPath.read(head - behind, place)
      spot.x = toX(place.x)
      spot.y = toY(place.y)
      spot.z = place.z * shot.zoom
      const twist = rise(NECK, 0.004, i / (SPINE_POINTS - 1))
      spot.roll = mix(place.roll, face, twist) * side
      spot.perspective = place.perspective
      spot.faded = place.faded * drying
    }
    fillOut(animalBody.spine, evenAt(at))
    const isMoving = Math.abs(at - this.lastAt) > 1e-5
    this.lastAt = at
    this.rest = clamp(this.rest + seconds * (isMoving ? -4 : 0.7))
    this.breathe(at, unit * shot.zoom)
    const neck = fallPath.read(head, newPlace())
    const nose = fallPath.read(head + unit * 0.9, newPlace())
    const heading = Math.atan2(nose.y - neck.y, nose.x - neck.x)
    if (was) {
      const slides =
        at > ON_RAIL
          ? this.slidesOf(was, { head, long, toX, toY, zoom: shot.zoom })
          : null
      this.beginJoin(was, {
        size: wasScale / animalBody.scale,
        heading,
        from: head,
        slides,
      })
    }
    const turn = this.stepJoin()
    if (this.join) animalBody.easeTip(this.joinLeft)
    /** 1 when the back of the head is up or down on the screen, 0 toward us. */
    const sideways = Math.sin(face) ** 3
    const bearing: Bearing = {
      heading: heading + turn,
      lift: 0,
      jaw: mix(0.1, 1, partOf(at, 'jaw')) * rise(0.1, 0.4, growth.skull),
      spread: mix(1, 0.7, this.effort),
      steer: 0,
      flow: FALLING * rise(0.47, 0.34, at),
      wind: rise(0.38, 0.52, at),
      pace: clamp(this.effort),
      rush: mix(0.25, 0.7, this.effort) * rise(0.93, 0.86, at),
      look: this.held ?? {
        yaw: (through(YAW, at) + look.x * 0.12) * side * sideways,
        nod: (through(NOD, at) + look.y * 0.08) * Math.abs(sideways),
      },
    }
    animalBody.follow(seconds, bearing)
  }

  /** The finished dragon is never quite still. The head keeps its place. */
  private breathe(at: number, unit: number) {
    const { spine, clock } = this.animalBody
    const high =
      BREATH.high *
      unit *
      ease(this.rest) *
      rise(0.72, 0.88, at) *
      rise(0.995, 0.95, at)
    if (high <= 0) return
    const ways = spine.map((_, i) => {
      const a = spine[Math.max(0, i - 1)]
      const b = spine[Math.min(spine.length - 1, i + 1)]
      return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0
    })
    for (const [i, spot] of spine.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const by =
        high *
        rise(0.02, 0.2, share) *
        Math.sin(clock * BREATH.pace - share * BREATH.waves)
      const way = ways[i] ?? 0
      spot.x -= Math.sin(way) * by
      spot.y += Math.cos(way) * by
    }
  }

  private beginJoin(
    was: readonly {
      x: number
      y: number
      z: number
      roll: number
      perspective: number
    }[],
    {
      size,
      heading,
      from,
      slides,
    }: {
      size: number
      heading: number
      from: number
      slides: readonly Landing[] | null
    }
  ) {
    const { spine, head } = this.animalBody
    const [ax, ay] = head.frame.ahead
    this.isNew = false
    const landed = slides?.[0]?.far ?? 0
    this.join = {
      age: 0,
      ahead: slides ? landed - from : 0,
      isAlong: slides !== null,
      turn: turnBetween(heading, Math.atan2(ay, ax)),
      spots: spine.map((to, i) => {
        const from = was[i] ?? to
        const on = slides?.[i] ?? { ...to, far: 0 }
        return {
          behind: slides ? landed - on.far : null,
          x: from.x - on.x,
          y: from.y - on.y,
          z: from.z - on.z,
          roll: turnBetween(to.roll, from.roll),
          perspective: from.perspective * size - to.perspective,
        }
      }),
    }
  }

  /**
   * Flown home it lies along the rail already, only not quite as far as it
   * should. So it slides along the loops, and is never pulled across them.
   */
  private slidesOf(
    was: readonly { x: number; y: number; z: number }[],
    { head, long, toX, toY, zoom }: Laid
  ): Landing[] {
    const { fallPath, place } = this
    const step = long / (SPINE_POINTS - 1) / FINER
    /** It landed at the very end, and the story may have gone on since. */
    let last = Math.max(head, headDistanceAt(fallPath, 1)) + step * FINER * 2
    const first = Math.ceil((last - head) / step) + FINER * 4
    return was.map(({ x, y, z }, i) => {
      const reach = i === 0 ? first : FINER * 3
      const best = { x, y, z, far: 0 }
      let least = Number.POSITIVE_INFINITY
      let found = last
      for (let k = 0; k <= reach; k++) {
        const there = last - k * step
        fallPath.read(there, place)
        const spot = { x: toX(place.x), y: toY(place.y), z: place.z * zoom }
        const off = Math.hypot(spot.x - x, spot.y - y, spot.z - z)
        if (off >= least) continue
        least = off
        found = there
        Object.assign(best, spot)
      }
      last = found
      best.far = found
      return best
    })
  }

  /** Where the story is. */
  private now = 0

  /** Every piece stays behind the one before it, however fast the story runs. */
  private behindOf(i: number, usual: number): number {
    const { join, joinLeft } = this
    const landed = join?.spots[i]?.behind ?? null
    if (!join || landed === null) return usual
    return mix(usual, landed, joinLeft) - join.ahead * joinLeft
  }

  /** How far the head still had to go when it came onto the rail, in pixels. */
  get headOff(): number {
    const { join, shot, place, fallPath } = this
    const off = join?.spots[0]
    if (!(join && off)) return 0
    const { perspective } = fallPath.read(
      headDistanceAt(fallPath, this.now),
      place
    )
    return (
      Math.hypot(off.x, off.y) +
      Math.abs(join.ahead) * 2.4 * perspective * shot.zoom
    )
  }

  private get joinLeft() {
    const { join } = this
    if (!join) return 0
    const left = 1 - ease(join.age / JOIN_SECONDS)
    /** A reader who races on leaves it less time: before the climb it is there. */
    return join.isAlong ? left * rise(RAIL_SOON, ON_RAIL, this.now) : left
  }

  /** Brings it onto the rail. Returns how far the head is still turned. */
  private stepJoin(): number {
    const { join, animalBody } = this
    if (!join) return 0
    const left = this.joinLeft
    for (const [i, spot] of animalBody.spine.entries()) {
      const off = join.spots[i]
      if (!off) continue
      spot.x += off.x * left
      spot.y += off.y * left
      spot.z += off.z * left
      spot.roll += off.roll * left
      spot.perspective += off.perspective * left
    }
    if (left <= 0) this.join = null
    return join.turn * left
  }
}

/** Far parts are drawn thicker than they would look, up to as thick as near ones. */
function fillOut(line: readonly SpinePoint[], share: number) {
  const nearest = Math.max(...line.map(({ perspective }) => perspective))
  for (const spot of line) spot.heft = (nearest / spot.perspective) ** share
}

/** Takes the shake out of a row of shots. */
function smoothed(shots: readonly Shot[], reach: number): Shot[] {
  return shots.map((_, i) => {
    const sum = { x: 0, y: 0, zoom: 0, weight: 0 }
    for (let k = -reach; k <= reach; k++) {
      const near = shots[clamp(i + k, 0, shots.length - 1)]
      if (!near) continue
      const weight = Math.cos((k / (reach + 1)) * (Math.PI / 2)) ** 2
      sum.x += near.x * weight
      sum.y += near.y * weight
      sum.zoom += Math.log(near.zoom) * weight
      sum.weight += weight
    }
    return {
      x: sum.x / sum.weight,
      y: sum.y / sum.weight,
      zoom: Math.exp(sum.zoom / sum.weight),
    }
  })
}

/** The zoom at which the finished pose just fits a window. */
export function fitOf(width: number, height: number): number {
  return Math.min(width / (SHEET.width * 0.985), height / (SHEET.height * 1.02))
}
