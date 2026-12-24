import type { Axes, Vec3 } from '@/components/effects/koi/shared/vectors'

/** A leg as the drawing shows it, in pixels of the drawing. */
export interface Drawn {
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  /** For each toe one can see: its last knuckle, and the tip of its claw. */
  toes: readonly (readonly [knuckle: Vec3, tip: Vec3])[]
}

export interface LegPlan {
  name: string
  isHind: boolean
  /** 1 on the flank `Hold.side` points to, -1 on the other one. */
  flank: 1 | -1
  /** Thickness of everything, 1 for the leg nearest to us. */
  thick: number
  drawn: Drawn
  /**
   * The foot in that drawing, seen from the lower leg. Found by
   * `bun lib/scripts/beast/feet.ts`, which lays the mesh over the drawing.
   */
  foot: Axes
}

/** The four legs, two pairs, as they are held in the finished pose. */
export const LEGS: readonly LegPlan[] = [
  {
    name: 'front, near side',
    isHind: false,
    flank: -1,
    thick: 1,
    foot: [
      [0.8751, -0.2651, -0.4049],
      [-0.4818, -0.5565, -0.6769],
      [-0.0459, 0.7874, -0.6147],
    ],
    drawn: {
      hip: [1165, 1082, 84],
      knee: [1002, 1188, 120],
      ankle: [1165, 1312, 150],
      palm: [1192, 1336, 156],
      toes: [
        [
          [1075, 1370, 170],
          [1087, 1460, 176],
        ],
        [
          [1275, 1390, 190],
          [1260, 1475, 196],
        ],
        [
          [1350, 1312, 160],
          [1372, 1425, 160],
        ],
      ],
    },
  },
  {
    name: 'front, far side',
    isHind: false,
    flank: 1,
    thick: 0.64,
    foot: [
      [0.8939, 0.4309, 0.1237],
      [-0.4397, 0.7886, 0.4299],
      [0.0877, -0.4387, 0.8944],
    ],
    drawn: {
      hip: [1540, 700, -60],
      knee: [1654, 736, -90],
      ankle: [1766, 754, -40],
      palm: [1796, 750, -34],
      toes: [
        [
          [1820, 670, -30],
          [1862, 697, -30],
        ],
        [
          [1890, 720, -30],
          [1930, 773, -30],
        ],
        [
          [1895, 780, -30],
          [1883, 840, -30],
        ],
        [
          [1745, 820, -30],
          [1785, 858, -30],
        ],
      ],
    },
  },
  {
    name: 'hind, far side',
    isHind: true,
    flank: 1,
    thick: 0.56,
    foot: [
      [0.6582, -0.7124, -0.2433],
      [-0.7319, -0.6812, 0.0145],
      [-0.1761, 0.1685, -0.9699],
    ],
    drawn: {
      hip: [1938, 364, -345],
      knee: [1922, 478, -300],
      ankle: [2118, 470, -290],
      palm: [2164, 430, -284],
      toes: [
        [
          [2140, 370, -280],
          [2172, 345, -280],
        ],
        [
          [2195, 360, -280],
          [2262, 350, -280],
        ],
        [
          [2255, 385, -280],
          [2307, 435, -280],
        ],
        [
          [2245, 425, -280],
          [2262, 493, -280],
        ],
      ],
    },
  },
  {
    name: 'hind, near side',
    isHind: true,
    flank: -1,
    thick: 0.58,
    foot: [
      [0.8585, -0.0704, -0.508],
      [-0.349, -0.8059, -0.4782],
      [-0.3758, 0.5878, -0.7164],
    ],
    drawn: {
      hip: [2058, 796, -300],
      knee: [1984, 906, -266],
      ankle: [2086, 984, -250],
      palm: [2106, 1002, -246],
      toes: [
        [
          [2035, 1015, -240],
          [2053, 1071, -240],
        ],
        [
          [2165, 1040, -240],
          [2160, 1095, -240],
        ],
        [
          [2210, 995, -240],
          [2225, 1060, -240],
        ],
        [
          [2165, 960, -240],
          [2208, 970, -240],
        ],
      ],
    },
  },
]
