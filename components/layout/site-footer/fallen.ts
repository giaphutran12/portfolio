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
}

/** The box is `.petals` in details.module.css. */
export const FLOORS: Record<'wide' | 'tall', Floor> = {
  wide: {
    most: 2600,
    far: 0.0038,
    front: 0.0155,
    begins: 0.08,
    light: { x: 0.26, y: 0.5, wide: 0.42, high: 0.75 },
    spread: 0.2,
    man: { left: 0.118, right: 0.19, feet: 0.47 },
  },
  tall: {
    most: 1300,
    far: 0.0078,
    front: 0.038,
    begins: 0.08,
    light: { x: 0.5, y: 0.5, wide: 0.72, high: 0.8 },
    spread: 0.3,
    man: { left: 0.16, right: 0.31, feet: 0.37 },
  },
}

/** After this long the floor is full. */
const FULL_AFTER = 3600
const TRIES = 8
const DIMMEST = 0.2

export interface Fallen {
  /** The middle of the petal, in shares of the floor. */
  x: number
  y: number
  /** In widths of the floor. */
  size: number
  /** How it lies, in radians. */
  turn: number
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
  const { far, front, begins, light, spread, man } = floor
  let x = light.x
  let y = 1
  let size = front
  for (let go = 0; go < TRIES; go++) {
    const use = go * 3
    /** As many on every stone, and the far stones are small. */
    const deep = chance(petal, use)
    size = 1 / (1 / far + (1 / front - 1 / far) * deep)
    y = begins + ((size - far) / (front - far)) * (1 - begins)
    const bell =
      Math.sqrt(-2 * Math.log(1 - chance(petal, use + 1) * 0.98)) *
      Math.cos(chance(petal, use + 2) * Math.PI * 2)
    x = light.x + bell * spread
    const isOnHim = x + size > man.left && x - size < man.right && y < man.feet
    if (x > 0 && x < 1 && !isOnHim) break
  }
  const away = Math.hypot(
    (x - light.x) / light.wide,
    (y - light.y) / light.high
  )
  return {
    x,
    y,
    size: size * (0.8 + chance(petal, 40) * 0.4),
    turn:
      (chance(petal, 41) - 0.5) * 1.5 + (chance(petal, 42) > 0.5 ? Math.PI : 0),
    light: DIMMEST + (1 - DIMMEST) * Math.exp(-away * away * 1.1),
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
