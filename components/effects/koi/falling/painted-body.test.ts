import { describe, expect, test } from 'bun:test'
import {
  AnimalBody,
  KNOTS,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import { FallScene, makeDragonRig } from './fall-scene'

const STORY_TICKS = 200
const TOLERANCE = 0.2
const PLACES_ALONG = [0, 0.2, 0.45, 0.7, 1] as const

const SCREENS = {
  computer: { width: 1440, height: 810 },
  phone: { width: 360, height: 780 },
} as const

function climb({ width, height }: { width: number; height: number }) {
  const { fallPath, seats, legs } = makeDragonRig()
  const body = new AnimalBody(3.4, 1.12, { legs, seats })
  const scene = new FallScene(fallPath, body)
  scene.planCamera(width, height)
  return { body, scene }
}

function skinNumbers(body: AnimalBody): number[] {
  const width = SPINE_POINTS
  const data = new Float32Array(width * 4 * 2)
  body.writeBones({ data, width }, 0)
  return PLACES_ALONG.flatMap((share) => {
    const at = Math.round(share * (width - 1)) * 4
    const below = at + width * 4
    return [
      data[at] ?? 0,
      (data[at + 3] ?? 0) * 100,
      data[below + 1] ?? 0,
      (data[below + 2] ?? 0) * 100,
      (data[below + 3] ?? 0) * 100,
    ]
  })
}

function hairNumbers(body: AnimalBody): number[] {
  const data = new Float32Array(KNOTS * 4 * body.strandCount)
  body.writeStrands({ data, width: KNOTS }, 0)
  const middle = Math.floor(KNOTS / 2) * 4 + 4
  return [0, 9, 20, 27, 34, 36, 40, 50].flatMap((row) => {
    const at = row * KNOTS * 4 + middle
    return [data[at] ?? 0, data[at + 1] ?? 0]
  })
}

function clawNumbers(body: AnimalBody): number[] {
  return body.shapes.flatMap(({ bones, toes }) => [
    ...[0, 20, 37, 60, 130].map((at) => bones[at] ?? 0),
    toes[2]?.tip[0] ?? 0,
    toes[2]?.tip[1] ?? 0,
  ])
}

function played(screen: { width: number; height: number }, upTo: number) {
  const { body, scene } = climb(screen)
  for (let tick = 0; tick <= upTo * STORY_TICKS; tick++) {
    scene.pose(tick / STORY_TICKS, 1 / 60, { top: 40 })
  }
  return [
    scene.shot.x,
    scene.shot.y,
    scene.shot.zoom * 100,
    ...body.head.late.map((share) => share * 100),
    ...skinNumbers(body),
    ...hairNumbers(body),
    ...clawNumbers(body),
  ].map((value) => Math.round(value * 10) / 10 || 0)
}

// biome-ignore format: recorded numbers read best in rows
const RECORDED: readonly (readonly [
  screen: keyof typeof SCREENS,
  at: number,
  recorded: readonly number[],
])[] = [
  ['computer', 0.1, [
    1390.1, 1674.7, 192.4, -0.9, 43.9, 0, 730.6, 0, 24.2, 5.5, 0,
    756.8, 0, 33.8, 20.5, 0, 762.3, 0, 30.7, 25.7, 0, 740.8,
    0, 19.1, 22.7, 0, 702.6, 0, 9.2, -0.8, 0, 792.4, 317,
    707.3, 353.6, 766.4, 423.9, 678.2, 530.3, 755.9, 249.6, -3340.6, -3557.2, -3340.6,
    -3557.2, -3340.6, -3557.2,
  ]],
  ['computer', 0.42, [
    1878.9, 649.7, 220.6, -60, 33.4, 0, 1130.6, -102.6, 27.8, 2.9, 0,
    923.2, -102.6, 42.7, 23, 0, 671.4, -102.6, 31, 55.9, 0, 417.2,
    -102.6, 27.8, 77.1, 0, 103.9, -102.6, 1.5, 64.7, 0, 1058.1, 386.9,
    1040, 354.8, 559.5, 510.7, 59.5, 440.3, 1135.7, 285.4, 1091.1, 374.8, 1092.7,
    376.9, 1198.6, 384.4, 26.9, 23.9, -20.3, 1051.4, 4.6, 1025.4, 471.1, 17.4,
    27.7, -24.3, 1031.8, -16.3, 985.8, 418.5, -27.1, 19.4, -2.8, 514.8, -2.3,
    490.3, 531.5, -30.6, 6.8, -31.8, 527.5, -3.8, 506.4, 575.5,
  ]],
  ['computer', 0.6, [
    2082.7, 810, 70.6, 57.7, 33.2, 0, 639.7, 199, 19.5, 88.2, 0,
    594.3, 146.6, 23.8, -0.7, 0, 916.7, 124.8, 12.6, -48.2, 0, 991.6,
    -74.1, 11.7, -29.2, 0, 845.7, -157.1, 0.7, -53.5, 0, 807.7, 280.5,
    805.6, 275.6, 643.6, 324.1, 849.5, 273.6, 541.2, 431.5, 560.8, 471.5, 550.5,
    452.6, 639.4, 361.3, -6.3, 29, -3.1, 445, -9.1, 400.4, 556.1, -6.2,
    30.5, -2.4, 449.2, 9.6, 403.5, 568, -15.2, -16.6, 17.5, 941.8, 2.8,
    965.2, 487.5, -2.7, 25, 14, 929.9, 21.9, 917.2, 490.7,
  ]],
  ['computer', 0.92, [
    1340.2, 765.5, 51.6, 26.7, 7.2, 0, 464, 195.5, 35.5, -25.8, 0,
    146.6, 20.2, 46.1, -52.7, 0, 568.5, 165.8, 27.7, -17.2, 15.2, 1062.7,
    146.6, 13.4, 35.4, 0, 1293.6, -157.1, 0.5, 3.2, 0, 1166.8, 347.8,
    1165.3, 344.2, 1047, 379.6, 1214.9, 345, 385.4, 355.3, 471.8, 252.7, 523,
    361.2, 377.1, 546.7, 52.5, -38.2, -143.3, 632.7, 43.1, 703.6, 822.2, 34.6,
    -53.7, -66.4, 935, 15.9, 991.9, 420.1, 60.7, -89.4, -18.2, 1078.8, 50.4,
    1191.1, 302.9, 50.4, -27, -68.6, 1102.5, 4.8, 1162.5, 614.4,
  ]],
  ['phone', 0.1, [
    1390.1, 1674.7, 181.9, -0.9, 43.9, 0, 190, 0, 22.9, 4.8, 0,
    214.8, 0, 31.9, 19.7, 0, 220, 0, 29, 25.5, 0, 199.7,
    0, 18.1, 23.2, 0, 163.5, 0, 8.7, -0.7, 0, 248.4, 309.1,
    168.1, 343.6, 223.8, 410.1, 140.5, 510.6, 213.9, 245.3, -2675.5, -3325.2, -2675.5,
    -3325.2, -2675.5, -3325.2,
  ]],
  ['phone', 0.42, [
    1884.4, 650.1, 61.6, -60, 34.9, 0, 291.3, -102.6, 7.8, 20.6, 0,
    233.4, -102.6, 11.9, 36.9, 0, 163, -102.6, 8.7, 57.1, 0, 92.1,
    -102.6, 7.8, 67.6, 0, 4.6, -102.6, 0.4, 58.7, 0, 271, 413.5,
    266, 404.6, 131.8, 448.1, -7.8, 428.4, 292.8, 385.1, 280.2, 410.2, 280.7,
    410.7, 310.2, 412.8, 7.5, 6.7, -5.7, 269.1, 1.3, 261.9, 437.1, 4.9,
    7.7, -6.8, 263.7, -4.5, 250.8, 422.4, -7.6, 5.4, -0.8, 119.3, -0.7,
    112.5, 453.9, -8.5, 1.9, -8.9, 122.9, -1.1, 117, 466.2,
  ]],
  ['phone', 0.6, [
    2056.6, 854.3, 31.7, 51.8, 36.8, 0, 152.3, 199, 8.7, 85.4, 0,
    131.9, 146.6, 10.7, -23.3, 0, 276.5, 124.8, 5.6, -27.6, 0, 310.1,
    -74.1, 5.2, -52.4, 0, 244.6, -157.1, 0.3, -34.4, 0, 227.6, 342.2,
    226.7, 340, 154, 361.7, 246.5, 339.2, 108, 409.8, 116.8, 427.7, 112.2,
    419.3, 152, 378.4, -2.8, 13, -1.4, 64.9, -4.1, 44.9, 465.8, -2.8,
    13.7, -1.1, 66.8, 4.3, 46.3, 471.2, -6.8, -7.5, 7.8, 287.8, 1.3,
    298.2, 435, -1.2, 11.2, 6.3, 282.4, 9.8, 276.7, 436.4,
  ]],
  ['phone', 0.92, [
    1340.2, 766.4, 13.5, 15.1, 1.4, 0, 113, 195.5, 9.3, 11.8, 0,
    30, 20.2, 12.1, -6.3, 0, 140.4, 165.8, 7.2, -2.7, 15.2, 269.7,
    146.6, 3.5, 16.2, 0, 330, -157.1, 0.1, -15.9, 0, 296.9, 404.5,
    296.5, 403.5, 265.5, 412.8, 309.5, 403.6, 87.6, 405.8, 114.8, 379.9, 129.4,
    407, 91.1, 457.1, 13.7, -10, -37.5, 157.2, 11.3, 175.7, 528.6, 9.1,
    -14.1, -17.4, 236.2, 4.2, 251.1, 423.4, 15.9, -23.4, -4.8, 273.9, 13.2,
    303.2, 392.7, 13.2, -7.1, -17.9, 280.1, 1.2, 295.8, 474.2,
  ]],
]

describe.each(
  RECORDED
)('what the painter is given, on a %s at %d of the story', (screen, at, recorded) => {
  test('is what was recorded', () => {
    const now = played(SCREENS[screen], at)
    expect(now).toHaveLength(recorded.length)
    const moved = now.flatMap((value, i) => {
      const before = recorded[i] ?? Number.NaN
      return Math.abs(value - before) <= TOLERANCE
        ? []
        : [{ place: i, recorded: before, now: value }]
    })
    expect(moved).toEqual([])
  })
})
