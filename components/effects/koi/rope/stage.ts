import { clamp, mix, rise } from '@/components/effects/koi/numbers'
import { drawBolt } from './bolt'
import {
  type Dragon,
  koiHalf,
  type LegLook,
  type Look,
  longHalf,
  tapered,
} from './dragon'
import { InkMesh } from './ink-mesh'
import type { Camera } from './painter'
import { SHEET } from './pose'
import { LINKS } from './rope'
import {
  blendShot,
  climbedAt,
  closerAt,
  ease,
  effortAt,
  liftedAt,
  partOf,
  type Shot,
  SLICES,
  shotAt,
  strikeAt,
  through,
} from './story'
import { type Row, type Spot, Track } from './track'

/** Where the fall stands on the screen while the page holds still. */
export interface Place {
  width: number
  height: number
  /** Screen pixels from the top of the window. */
  lip: number
  foot: number
  /** The middle of the falling water at a height on the screen. */
  climbX: (y: number) => number
}

/** The water as the camera sees it, against how it was painted. */
export interface WaterShot {
  scale: number
  /** Screen pixels it moved, from the middle of the window. */
  x: number
  y: number
  /** 1 when the fall is out of sight and only darkness is left. */
  dry: number
}

/** Lip of the fall in the drawing's pixels, right below the pose. */
const LIP = { x: 1500, y: 1780 } as const
const KOI_LENGTH = 600
/** The fall is seen from further away than the pose, less so on a phone. */
const FAR = 0.5
const FAR_ON_PHONE = 1.05
/** As much body as lies round the near coil without touching itself. */
const FIRST_LENGTH = 3600

/** The way out: over its own flank, close past the eye, and gone. */
const EXIT: readonly Row[] = [
  [770, 600, 1, -34, 60, 1],
  [650, 652, 1, -34, 95, 1],
  [510, 726, 1.04, -32, 150, 1],
  [350, 846, 1.1, -30, 220, 1],
  [230, 1000, 1.18, -28, 300, 1],
  [130, 1210, 1.28, -26, 380, 1],
  [-20, 1470, 1.4, -24, 460, 1],
  [-300, 1760, 1.5, -22, 520, 1],
  [-760, 2020, 1.6, -20, 560, 1],
  [-1400, 2240, 1.6, -20, 560, 1],
  [-2100, 2440, 1.6, -20, 560, 1],
  [-5200, 3200, 1.6, -20, 560, 1],
  [-9800, 4300, 1.6, -20, 560, 1],
]
const GONE = 2700

const JAW = [
  [0, 0.12],
  [0.262, 0.1],
  [0.285, 0.55],
  [0.34, 0.2],
  [0.45, 0.35],
  [0.6, 0.3],
  [0.76, 0.5],
  [0.838, 1],
  [0.885, 1],
  [0.94, 0.55],
  [1, 0.35],
] as const

/** How far the head still is from its place in the pose, as a share. */
const LEAP = [
  [0.19, 1],
  [0.212, 0.63],
  [0.236, 0.34],
  [0.262, 0.13],
  [0.285, 0.02],
  [0.295, 0],
] as const

/** The size at which the pose just fits the window. */
export function fitOf(width: number, height: number): Shot {
  const tall = clamp((1.15 - width / height) / 0.5)
  const across = mix(SHEET.width, 2580, tall)
  return {
    x: 0,
    y: 0,
    zoom: Math.min(width / across, height / SHEET.height),
  }
}

/**
 * The fall, the leap, the change, the pose and the flight out, all from one
 * number: how far the reader has scrolled through the scene. Time only adds
 * breath: the tail beats, the mane swings, the body floats a little.
 */
export class Scene {
  readonly dragon: Dragon
  camera: Camera = { x: 0, y: 0, zoom: 1 }
  water: WaterShot = { scale: 1, x: 0, y: 0, dry: 0 }
  flash = 0
  readonly sky = new InkMesh(400)
  nose = { x: 0, y: 0 }
  /** Above zero while it is out of the water, in window pixels. */
  above = 0
  /** 1 while it still waits under the water at the foot of the fall. */
  sunk = 0
  /** A bite of food: it shoots up a little, then this dies away. */
  kick = 0
  place: Place | null = null
  approach: Track | null = null
  readonly exit = new Track(EXIT)
  readonly spot: Spot = { x: 0, y: 0, z: 0, half: 0, roll: 0, light: 0 }
  /** Where the tail is in its beat. */
  phase = 0
  fit: Shot = { x: 0, y: 0, zoom: 1 }
  base: Shot = { x: 0, y: 0, zoom: 1 }
  private lipFar = 0
  private footFar = 0
  private below = 0
  clock = 0

  constructor(dragon: Dragon) {
    this.dragon = dragon
  }

  /** Lays the way up the fall for a window of this size. */
  lay(place: Place) {
    this.place = place
    const { width, height, lip, foot } = place
    /** The way through the water, without the corners of the ledges. */
    const climbX = (y: number) =>
      [-2, -1, 0, 1, 2].reduce(
        (sum, i) => sum + place.climbX(y + i * (foot - lip) * 0.055),
        0
      ) / 5
    this.fit = fitOf(width, height)
    const tall = clamp((1.15 - width / height) / 0.5)
    const zoom = this.fit.zoom * mix(FAR, FAR_ON_PHONE, tall)
    this.base = {
      x: LIP.x - (climbX(lip) - width / 2) / zoom,
      y: LIP.y - (lip - height / 2) / zoom,
      zoom,
    }
    const { pose } = this.dragon
    const rows: Row[] = []
    const leave = pose.nearest(1498, 762)
    const { spot } = this
    for (let far = 0; far < leave; far += 70) {
      pose.read(far, spot)
      rows.push([spot.x, spot.y, 1, 0, spot.z, 1])
    }
    rows.push([1502, 900, 1, 0, 40, 1], [1500, 1150, 1, 0, 30, 1])
    rows.push([LIP.x, 1450, 1, 0, 20, 1])
    const steps = 9
    for (let i = 0; i <= steps + 4; i++) {
      const y = mix(lip, foot, i / steps)
      rows.push([
        this.base.x + (climbX(y) - width / 2) / zoom,
        this.base.y + (y - height / 2) / zoom,
        1,
        0,
        10,
        1,
      ])
    }
    this.approach = new Track(rows)
    this.lipFar = this.approach.nearest(LIP.x, LIP.y, leave)
    this.footFar = this.approach.nearest(
      this.base.x + (climbX(foot) - width / 2) / zoom,
      this.base.y + (foot - height / 2) / zoom,
      this.lipFar
    )
  }

  /** How long the body is at a place in the story, in the drawing's pixels. */
  lengthAt(at: number) {
    return (
      mix(KOI_LENGTH, FIRST_LENGTH, partOf(at, 'length')) +
      (this.dragon.full - FIRST_LENGTH) * partOf(at, 'behind')
    )
  }

  /**
   * Builds the creature for a place in the story. `above` is how far the scene
   * still is below the top of the window, before the page holds it.
   */
  pose(at: number, seconds: number, above = 0, look = { x: 0, y: 0 }) {
    const { place, approach, dragon } = this
    if (!(place && approach)) return
    this.clock += seconds
    const effort = effortAt(at) + this.kick * 0.5
    this.kick *= Math.exp(-seconds * 1.6)
    this.phase += seconds * mix(1.1, 13, clamp(effort))
    const flown = this.flownAt(at)
    const { length, back } = this.line(at, { approach, effort, flown })
    this.film(at, above, place)
    this.flash = strikeAt(at)
    this.sky.clear()
    const { rope } = dragon
    const end = Math.round(LINKS * 0.96)
    drawBolt(this.sky, [rope.x[end] ?? 0, rope.y[end] ?? 0, 0], {
      strong: this.flash,
      clock: this.clock,
      tall: place.height / this.camera.zoom,
      thick: clamp(0.8 / this.camera.zoom, 1, 3),
    })
    dragon.dress(this.lookOf(at, { length, flown, effort, look }), seconds)
    this.above = this.riseOf(place, above, back)
  }

  private flownAt(at: number) {
    const [start, end] = SLICES.flight
    const t = clamp((at - start) / (end - start))
    return (this.dragon.full + GONE) * (0.35 * t * t + 0.65 * t ** 3)
  }

  private backAt(at: number, effort: number) {
    if (at >= 0.295) return 0
    const far =
      at < 0.19
        ? mix(this.footFar, this.lipFar, climbedAt(at))
        : this.lipFar * through(LEAP, at)
    const wet = rise(0.215, 0.18, at)
    const { clock } = this
    const surge = Math.sin(clock * 1.9) * 30 + Math.sin(clock * 3.1 + 1) * 14
    return Math.max(
      0,
      far +
        (surge * mix(0.6, 1, effort) - this.kick * 260 + this.sunk * 900) * wet
    )
  }

  /** Lays every link of the rope on its way. */
  private line(
    at: number,
    {
      approach,
      effort,
      flown,
    }: { approach: Track; effort: number; flown: number }
  ) {
    const { dragon, spot, phase, clock, exit } = this
    const { rope, pose, full } = dragon
    const back = this.backAt(at, effort)
    const length = this.lengthAt(at)
    const size = partOf(at, 'size')
    const done = length / full
    const posed = rise(0.8, 0.845, at) * rise(0.9, 0.885, at)
    const sweep = mix(
      KOI_LENGTH * 0.115 * mix(0.35, 1, clamp(effort)),
      mix(17, 4, posed),
      size
    )
    const waves = mix(6.4 / KOI_LENGTH, 1 / 380, size)
    rope.skin = partOf(at, 'skin')
    for (let i = 0; i < LINKS; i++) {
      const share = i / (LINKS - 1)
      const far = share * length
      let long = 1
      if (back > 0) approach.read(back + far, spot)
      else {
        const way = far - flown
        if (way < 0) {
          exit.read(-way, spot)
          long = spot.half
        } else {
          pose.read(way, spot)
          long = clamp(spot.half / Math.max(1, longHalf(way / full)), 0.2, 3)
        }
      }
      const grown = longHalf(far / full) * long * tapered(share, done)
      const env = mix(0.16 + 0.84 * share ** 1.7, rise(0.02, 0.3, share), size)
      const swim = Math.sin(phase - far * waves) * sweep * env
      const drift = Math.sin(clock * 0.7 - far / 900) * 5 * size * env
      rope.x[i] = spot.x
      rope.y[i] = spot.y
      rope.z[i] = spot.z
      rope.half[i] = mix(koiHalf(share), grown, size)
      rope.roll[i] = mix(16, spot.roll, size)
      rope.light[i] = mix(1, spot.light, size)
      rope.lost[i] = 0
      this.bends[i] = swim + drift
    }
    this.bend()
    return { length, back }
  }

  private bends = new Float32Array(LINKS)

  /** Pushes the links sideways, each at a right angle to its own way. */
  private bend() {
    const { bends } = this
    const { x, y } = this.dragon.rope
    const last = LINKS - 1
    const ways = this.ways
    for (let i = 0; i < LINKS; i++) {
      const a = Math.max(0, i - 1)
      const b = Math.min(last, i + 1)
      const dx = (x[b] ?? 0) - (x[a] ?? 0)
      const dy = (y[b] ?? 0) - (y[a] ?? 0)
      const size = Math.hypot(dx, dy) || 1
      ways[i * 2] = dy / size
      ways[i * 2 + 1] = -dx / size
    }
    for (let i = 0; i < LINKS; i++) {
      x[i] = (x[i] ?? 0) + (ways[i * 2] ?? 0) * (bends[i] ?? 0)
      y[i] = (y[i] ?? 0) + (ways[i * 2 + 1] ?? 0) * (bends[i] ?? 0)
    }
  }

  private ways = new Float32Array(LINKS * 2)

  private film(at: number, above: number, { width, height }: Place) {
    const { base, fit } = this
    const aimed = shotAt(at)
    const shot = {
      x: aimed.x + fit.x * rise(0.6, 0.78, at),
      y: aimed.y,
      zoom: aimed.zoom * fit.zoom,
    }
    const seen = blendShot(base, shot, liftedAt(at), closerAt(at))
    this.camera = { ...seen, y: seen.y - above / seen.zoom }
    this.water = {
      scale: seen.zoom / base.zoom,
      x: (base.x - seen.x) * seen.zoom,
      y: (base.y - seen.y) * seen.zoom,
      dry: rise(0.245, 0.33, at),
    }
    const { rope } = this.dragon
    const put = (i: number) => ({
      x: ((rope.x[i] ?? 0) - seen.x) * seen.zoom + width / 2,
      y: ((rope.y[i] ?? 0) - seen.y) * seen.zoom + height / 2 + above,
    })
    this.nose = put(0)
  }

  /** A place on the koi in window pixels, as if the camera stood still. */
  wetAt(share: number): { x: number; y: number } {
    const { base, place } = this
    const { rope } = this.dragon
    const i = Math.round(clamp(share) * (LINKS - 1))
    return {
      x: ((rope.x[i] ?? 0) - base.x) * base.zoom + (place?.width ?? 0) / 2,
      y:
        ((rope.y[i] ?? 0) - base.y) * base.zoom +
        (place?.height ?? 0) / 2 +
        this.below,
    }
  }

  private riseOf({ lip }: Place, above: number, back: number) {
    this.below = above
    const rise_ = lip + above - this.wetAt(0).y
    return back === 0 ? Math.max(rise_, 1) : rise_
  }

  drawn() {
    return { ...this.dragon.drawn(), sky: this.sky }
  }

  /** Length of the koi in window pixels, as it is in front of the fall. */
  get small() {
    return KOI_LENGTH * this.base.zoom
  }

  private lookOf(
    at: number,
    {
      length,
      flown,
      effort,
      look,
    }: {
      length: number
      flown: number
      effort: number
      look: { x: number; y: number }
    }
  ): Look {
    const free = ease(flown / 1500)
    const leg = (
      slice: 'frontLeft' | 'frontRight' | 'hindLeft' | 'hindRight',
      claws: 'frontClaws' | 'hindClaws'
    ): LegLook => ({
      grown: partOf(at, slice),
      claws: partOf(at, claws),
      loose: free,
    })
    const gasp =
      0.1 * Math.max(0, Math.sin(this.clock * 4.2)) * rise(0.3, 0.2, at)
    return {
      growth: {
        skull: partOf(at, 'skull'),
        antlers: partOf(at, 'antlers'),
        mane: partOf(at, 'mane'),
        whiskers: partOf(at, 'whiskers'),
        fangs: partOf(at, 'fangs'),
        eyes: partOf(at, 'eyes'),
      },
      stance: {
        jaw: through(JAW, at) + gasp,
        yaw: look.x * partOf(at, 'skull'),
        nod: look.y * partOf(at, 'skull'),
        roll: 0,
        lead: 0,
      },
      legs: [
        leg('frontLeft', 'frontClaws'),
        leg('frontRight', 'frontClaws'),
        leg('hindLeft', 'hindClaws'),
        leg('hindRight', 'hindClaws'),
      ],
      fin: partOf(at, 'fin'),
      tail: partOf(at, 'tail'),
      paired: rise(0.37, 0.46, at),
      length,
      size: partOf(at, 'size'),
      pace: clamp(effort + rise(0, 1200, flown) * 0.6),
    }
  }
}
