/**
 * The moves of a dragon dance (múa rồng). The pearl draws a figure in the air
 * and the head runs after it. A figure is a row of spots, by how far they are
 * from the middle of the ground: first along its longer side, then across it.
 * One is half of its shorter side, so a circle is a circle on every screen.
 */
export type Spot = readonly [along: number, across: number]

/** Half the length of the ground, where half its width is 1. */
type Length = number

export interface Move {
  name: string
  /** His top speed: so many ones a second. Bends slow him by themselves. */
  speed: number
  spots: (long: Length) => Spot[]
}

const FULL = Math.PI * 2

/** So many spots along a figure, from its start at 0 to its end at 1. */
const drawn = (count: number, at: (share: number) => Spot): Spot[] =>
  Array.from({ length: count + 1 }, (_, i) => at(i / count))

/** Loop after loop in one direction, each about `wide` across. */
const circles = (turns: number, wide: number, at: Spot = [0, 0]): Spot[] =>
  drawn(Math.ceil(turns * 12), (share) => [
    at[0] + wide * Math.sin(share * turns * FULL),
    at[1] - wide * Math.cos(share * turns * FULL),
  ])

const eight: Move = {
  name: 'eight',
  speed: 2.4,
  spots: (long) =>
    drawn(30, (share) => {
      const angle = share * FULL * 1.25
      return [long * 0.86 * Math.sin(angle), 0.8 * Math.sin(angle * 2)]
    }),
}

/** A great ring, and then right through the middle of it and out. */
const throughTheRing: Move = {
  name: 'through the ring',
  speed: 2.5,
  spots: (long) => [
    ...circles(1.5, 0.8),
    [-0.32, 0.72],
    [-0.5, 0.4],
    [-0.36, 0.08],
    [0, -0.05],
    [long * 0.55, 0.1],
    [long * 0.9, 0.2],
  ],
}

/** Loops that wander from one end to the other, like a spring. */
const corkscrew: Move = {
  name: 'corkscrew',
  speed: 2.4,
  spots: (long) =>
    drawn(40, (share) => {
      const angle = share * FULL * 3
      return [
        long * 0.95 * (share * 2 - 1) - 0.62 * Math.sin(angle),
        -0.68 * Math.cos(angle),
      ]
    }),
}

/** Up and down over the hills, in at one end and out at the other. */
const hills: Move = {
  name: 'hills',
  speed: 2.5,
  spots: (long) =>
    drawn(24, (share) => [
      long * 0.98 * (share * 2 - 1),
      0.72 * Math.sin(share * FULL * 1.75),
    ]),
}

/** Round and round, closer and closer, until he stands in his own coil. */
const coil: Move = {
  name: 'coil',
  speed: 2.0,
  spots: () =>
    drawn(30, (share) => {
      const angle = share * FULL * 2.1
      const wide = 0.85 - 0.45 * share
      return [wide * Math.sin(angle), -wide * Math.cos(angle)]
    }),
}

/** One long bow over the whole ground, from corner to corner. */
const bow: Move = {
  name: 'bow',
  speed: 2.9,
  spots: (long) =>
    drawn(14, (share) => {
      const along = share * 2 - 1
      return [long * 0.98 * along, 1.5 * along ** 2 - 0.8]
    }),
}

/** Straight across, round outside of the window, and across again. */
const crossings: Move = {
  name: 'crossings',
  speed: 3.2,
  spots: (long) =>
    drawn(40, (share) => {
      const angle = share * FULL * 1.5
      return [long * 1.03 * Math.sin(angle), 0.62 * Math.sin(angle * 2)]
    }),
}

/** Tight and fast round the words, which stay free in the middle. */
const roundTheWords: Move = {
  name: 'round the words',
  speed: 2.9,
  spots: (long) => {
    const isUpright = long > 2
    const far = isUpright ? 0 : long - 0.95
    return drawn(40, (share) => {
      const angle = share * FULL * 1.6
      const side = Math.sin(angle)
      const lean = Math.cos(angle)
      return [
        far * Math.sign(side) * Math.abs(side) ** 0.6 + 0.85 * side,
        -0.85 * lean,
      ]
    })
  },
}

/** Over any part of the page. */
export const SHOW: readonly Move[] = [
  eight,
  throughTheRing,
  corkscrew,
  hills,
  coil,
  bow,
]

/** Round the last words, which he wants the reader to click. */
export const FINALE: readonly Move[] = [
  roundTheWords,
  crossings,
  eight,
  roundTheWords,
  crossings,
  coil,
  throughTheRing,
]
