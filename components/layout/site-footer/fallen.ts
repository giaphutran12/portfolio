/** The open floor around the cross, on the wide drawing or the tall one. */
interface Floor {
  /** So many petals and the floor is full. */
  most: number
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

/** The box is `.petals` in details.module.css. */
export const FLOORS: Record<'wide' | 'tall', Floor> = {
  wide: {
    most: 3400,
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
    far: 0.0085,
    front: 0.031,
    begins: 0.08,
    light: { x: 0.5, y: 0.5, wide: 0.72, high: 0.8 },
    spread: 0.3,
    man: { left: 0.16, right: 0.31, feet: 0.37 },
    wall: { deep: 0.15, steep: 0.5 },
  },
}

/** After this long the floor is full. */
const FULL_AFTER = 3600
const TRIES = 24
const DIMMEST = 0.2
/** The pile thins out toward the far end of the floor, over so much of it. */
const THINS = 0.2

/** Petals from the side, two wide, and the edge that curls up and is dark. */
export const SHAPES = [
  {
    whole:
      'M-.95 .05C-.8-.35-.3-.6 .2-.55C.5-.52 .6-.42 .68-.3C.85-.28 .98-.1 .92 .1C.8 .42 .3 .58-.15 .5C-.5 .44-.75 .3-.95 .05Z',
    curl: 'M-.95 .05C-.5 .36 .3 .42 .92 .1C.8 .42 .3 .58-.15 .5C-.5 .44-.75 .3-.95 .05Z',
  },
  {
    whole:
      'M-1-.05C-.6-.4 .1-.42 .55-.3C.8-.22 .95-.05 1 .12C.7 .1 .55 .3 .15 .36C-.35 .42-.8 .2-1-.05Z',
    curl: 'M-1-.05C-.5 .16 .2 .18 1 .12C.7 .1 .55 .3 .15 .36C-.35 .42-.8 .2-1-.05Z',
  },
  {
    whole:
      'M-.9 .2C-.85-.2-.45-.55 .05-.5C.2-.48 .3-.3 .42-.38C.7-.5 .95-.2 .9 .08C.85 .35 .4 .5 0 .52C-.4 .54-.8 .45-.9 .2Z',
    curl: 'M-.9 .2C-.4 .42 .3 .36 .9 .08C.85 .35 .4 .5 0 .52C-.4 .54-.8 .45-.9 .2Z',
  },
  {
    whole:
      'M-.8-.1C-.5-.5 0-.4 .3-.5C.6-.4 .75-.15 .85 .15C.6 .22 .5 .4 .1 .42C-.1 .32-.3 .48-.5 .4C-.7 .3-.85 .1-.8-.1Z',
    curl: 'M-.8-.1C-.6 .18 .3 .24 .85 .15C.6 .22 .5 .4 .1 .42C-.1 .32-.3 .48-.5 .4C-.7 .3-.85 .1-.8-.1Z',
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

/** A number of its own for every petal and every use, from 0 to 1. */
function chance(petal: number, use: number): number {
  const wave = Math.sin(petal * 12.9898 + use * 78.233) * 43758.5453
  return wave - Math.floor(wave)
}

/**
 * Where a petal comes to lie. The same petal always lies in the same place, so
 * nobody has to remember any of them: their number is enough.
 */
export function placeOf(petal: number, floor: Floor): Fallen {
  const { far, front, begins, light, spread, man, wall } = floor
  let x = light.x
  let y = 1
  let size = front
  for (let go = 0; go < TRIES; go++) {
    const use = go * 4
    /** As many on every stone, and the far stones are small. */
    const deep = chance(petal, use)
    size = 1 / (1 / far + (1 / front - 1 / far) * deep)
    y = begins + ((size - far) / (front - far)) * (1 - begins)
    const bell =
      Math.sqrt(-2 * Math.log(1 - chance(petal, use + 1) * 0.98)) *
      Math.cos(chance(petal, use + 2) * Math.PI * 2)
    x = light.x + bell * spread
    const isOnHim = x + size > man.left && x - size < man.right && y < man.feet
    const isOnWall = y < wall.deep - wall.steep * x
    const isTooFar = (y - begins) / THINS < chance(petal, use + 3)
    if (x > 0 && x < 1 && !(isOnHim || isOnWall || isTooFar)) break
  }
  const away = Math.hypot(
    (x - light.x) / light.wide,
    (y - light.y) / light.high
  )
  return {
    x,
    y,
    size: size * (0.8 + chance(petal, 140) * 0.4),
    turn:
      (chance(petal, 141) - 0.5) * 1.1 +
      (chance(petal, 142) > 0.5 ? Math.PI : 0),
    shape: Math.floor(chance(petal, 143) * SHAPES.length),
    light: DIMMEST + (1 - DIMMEST) * Math.exp(-(away ** 2.6)),
  }
}

/** Petals fall as long as the page is open, whether anybody looks or not. */
let fallen = 0

/** How many lie there by now. */
export function countFallen(seconds: number, { most }: Floor): number {
  fallen = Math.max(fallen, Math.floor((seconds / FULL_AFTER) * most))
  return fallen
}

/** The next one to fall. */
export function nextPetal(): number {
  fallen += 1
  return fallen - 1
}
