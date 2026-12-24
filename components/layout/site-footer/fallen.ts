import { mix, scatter } from './numbers'
import type { Shape } from './screen'

/** The open floor around the cross, on the wide drawing or the tall one. */
export interface Floor {
  /** So many places, and the floor is full. PETALS can be shared out evenly. */
  most: number
  /** So many petals are in the air at once. */
  inAir: number
  /** The petals fall from so high, in widths of the floor. */
  drop: number
  /** The floor begins at this share of the box, and ends with it. */
  horizon: number
  /** Width of a petal at the far end and up front, in widths of the floor. */
  far: number
  front: number
  /** Where the far end lies, in heights of the floor. */
  begins: number
  /** The light falls here, and so wide. */
  light: { x: number; y: number; wide: number; high: number }
  spread: number
  /** Saladin. No petal lies on him, only in front of his feet. */
  man: { left: number; right: number; feet: number }
  /** The foot of the wall: so deep at the left edge, and so steep from there. */
  wall: { deep: number; steep: number }
}

/** The box is `.petals` in details.module.css: the floor and the air over it. */
export const FLOORS: Record<Shape, Floor> = {
  wide: {
    most: 3400,
    inAir: 90,
    drop: 0.3,
    horizon: 0.6067,
    far: 0.0036,
    front: 0.0125,
    begins: 0.08,
    light: { x: 0.26, y: 0.5, wide: 0.42, high: 0.75 },
    spread: 0.2,
    man: { left: 0.118, right: 0.19, feet: 0.47 },
    wall: { deep: 0.27, steep: 1.3 },
  },
  tall: {
    most: 1700,
    inAir: 45,
    drop: 0.6,
    horizon: 0.5912,
    far: 0.0085,
    front: 0.031,
    begins: 0.08,
    light: { x: 0.5, y: 0.5, wide: 0.72, high: 0.8 },
    spread: 0.3,
    man: { left: 0.16, right: 0.31, feet: 0.37 },
    wall: { deep: 0.15, steep: 0.5 },
  },
}

/**
 * There are so many different petals. After the last one the first falls again,
 * onto the very place where it lies: nothing under it changes or shows.
 */
export const PETALS = 3400

const TRIES = 24
const ROLLS_A_TRY = 4
const DIMMEST = 0.2
/** The pile thins out toward the far end of the floor, over so much of it. */
const THINS = 0.2

/** Petals from the side, two wide, and the edge that curls up and is dark. */
export const SHAPES = [
  {
    whole:
      'M-.95 .1L-.6-.3C-.3-.55 .1-.6 .35-.5L.5-.28L.75-.34C.95-.2 1 0 .85 .2C.55 .5 .1 .55-.3 .48L-.5 .3Z',
    curl: 'M-.95 .1C-.4 .4 .3 .4 .85 .2C.55 .5 .1 .55-.3 .48L-.5 .3Z',
  },
  {
    whole:
      'M-1 0C-.7-.35-.2-.5 .3-.42L.95-.1L1 .1C.7 .15 .6 .35 .2 .42L-.1 .3L-.45 .38Z',
    curl: 'M-1 0C-.4 .2 .3 .25 1 .1C.7 .15 .6 .35 .2 .42L-.1 .3L-.45 .38Z',
  },
  {
    whole:
      'M-.9 .25L-.8-.2C-.5-.5-.1-.55 .1-.42L.25-.55C.6-.55 .9-.25 .92 .05L.6 .42C.3 .55-.3 .55-.55 .45Z',
    curl: 'M-.9 .25C-.3 .42 .3 .36 .92 .05L.6 .42C.3 .55-.3 .55-.55 .45Z',
  },
  {
    whole:
      'M-.85-.05L-.4-.45L.05-.35C.4-.5 .75-.3 .9 .1L.55 .2L.35 .45C0 .4-.2 .5-.5 .38Z',
    curl: 'M-.85-.05C-.4 .25 .2 .28 .9 .1L.55 .2L.35 .45C0 .4-.2 .5-.5 .38Z',
  },
] as const

export interface Fallen {
  /** The middle of the petal, in shares of the floor. */
  x: number
  y: number
  /** In widths of the floor. */
  size: number
  /** How it lies, in radians. */
  turn: number
  /** Which of the petals it is, see SHAPES. */
  shape: number
  /** 1 in the light, less in the dark. */
  light: number
}

/** What the dice of a petal decide, by the number that keeps them apart. */
const DICE = {
  size: 140,
  turn: 141,
  isTurnedRound: 142,
  shape: 143,
  pace: 150,
  axisY: 151,
  axisZ: 152,
  side: 153,
  swing: 154,
  roll: 155,
  start: 156,
} as const

const rollOf = (petal: number, use: number) =>
  scatter(petal * 12.9898 + use * 78.233)

/** A number of its own for every petal and every use, from 0 to 1. */
export const chance = (petal: number, use: keyof typeof DICE) =>
  rollOf(petal, DICE[use])

interface Spot {
  x: number
  y: number
  size: number
}

const canLieAt = (spot: Spot, floor: Floor, thinning: number) =>
  isOnFloor(spot) &&
  !isOnSaladin(spot, floor) &&
  !isOnWall(spot, floor) &&
  !isTooFar(spot, floor, thinning)

const isOnFloor = ({ x }: Spot) => x > 0 && x < 1

const isOnSaladin = ({ x, y, size }: Spot, { man }: Floor) =>
  x + size / 2 > man.left && x - size / 2 < man.right && y < man.feet

const isOnWall = ({ x, y }: Spot, { wall }: Floor) =>
  y < wall.deep - wall.steep * x

const isTooFar = ({ y }: Spot, { begins }: Floor, thinning: number) =>
  (y - begins) / THINS < thinning

/** As many on every stone, and the far stones are small. */
function trySpot(petal: number, use: number, floor: Floor): Spot {
  const { far, front, begins, light, spread } = floor
  const size = 1 / mix(1 / far, 1 / front, rollOf(petal, use))
  const y = begins + ((size - far) / (front - far)) * (1 - begins)
  const bell =
    Math.sqrt(-2 * Math.log(1 - rollOf(petal, use + 1) * 0.98)) *
    Math.cos(rollOf(petal, use + 2) * Math.PI * 2)
  return { x: light.x + bell * spread, y, size }
}

function findSpot(petal: number, floor: Floor): Spot {
  for (let go = 0; ; go++) {
    const use = go * ROLLS_A_TRY
    const spot = trySpot(petal, use, floor)
    const isLastTry = go === TRIES - 1
    if (isLastTry || canLieAt(spot, floor, rollOf(petal, use + 3))) return spot
  }
}

function lightAt({ x, y }: Spot, { light }: Floor): number {
  const across = (x - light.x) / light.wide
  const down = (y - light.y) / light.high
  return mix(DIMMEST, 1, Math.exp(-(Math.hypot(across, down) ** 2.6)))
}

/**
 * Where a petal comes to lie. The same petal always lies in the same place, so
 * nobody has to remember any of them: their number is enough.
 */
export function placeOf(anyPetal: number, floor: Floor): Fallen {
  const petal = anyPetal % floor.most
  const spot = findSpot(petal, floor)
  return {
    x: spot.x,
    y: spot.y,
    size: spot.size * mix(0.8, 1.2, chance(petal, 'size')),
    turn:
      (chance(petal, 'turn') - 0.5) * 1.1 +
      (chance(petal, 'isTurnedRound') > 0.5 ? Math.PI : 0),
    shape: Math.floor(chance(petal, 'shape') * SHAPES.length),
    light: lightAt(spot, floor),
  }
}
