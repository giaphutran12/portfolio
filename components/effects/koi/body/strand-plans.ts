import { chance, clamp, mix } from '@/components/effects/koi/shared/numbers'
import { blend, unit, type Vec3 } from '@/components/effects/koi/shared/vectors'
import type { Bearing } from './animal-body'
import type { Growth } from './growth'
import type { StrandPlan } from './strand'

/** Where a soft part is rooted: on the head, the jaw, the tail, or a fin. */
export type Place = 'head' | 'mane' | 'jaw' | 'tail' | { leg: number }
export type Growing = 'mane' | 'whiskers' | 'fins' | 'tail'

export interface StrandGroup {
  place: Place
  grows: Growing
  plans: StrandPlan[]
}

const SIDES = [-1, 1] as const
const MANE_EACH_SIDE = 6

/** A lock starts near `from` and moves out with the hair it hangs on. */
const growingTo = (to: Vec3, from: Vec3) => ({
  root: to,
  grows: [from, to] as const,
})

/** Loose locks that fly on where the sculpted mane ends, on each side. */
export function maneOf(seed: number): StrandGroup[] {
  return SIDES.map((side) => ({
    place: 'mane' as const,
    grows: 'mane' as const,
    plans: Array.from({ length: MANE_EACH_SIDE }, (_, i) => {
      const low = i / (MANE_EACH_SIDE - 1)
      const wild = chance(seed + i * 3.7 + side)
      return {
        ...growingTo(
          [
            -1.15 - 0.45 * wild,
            mix(0.5, -0.72, low),
            side * (0.2 + 0.5 * Math.sin((0.1 + low * 0.7) * Math.PI)),
          ],
          [-0.47, -0.36, 0]
        ),
        way: unit([-1, mix(0.3, -0.24, low), side * 0.1]),
        tip: unit([-1, mix(0.7, -0.1, low) * (wild - 0.25), 0]),
        length: mix(2.3, 1.7, low) * (0.6 + 0.8 * wild),
        knots: 8,
        firm: 0.5,
        drag: 2.8,
      }
    }),
  }))
}

/** Where a whisker leaves the lip, for a koi and for a dragon. */
const LIP: Record<'koi' | 'dragon', Vec3> = {
  koi: [0.94, -0.07, 0.12],
  dragon: [1.82, -0.8, 0.24],
}

/**
 * The two long whiskers of the finished dragon, as seen from its side: spots
 * in units, first toward the nose, then toward the back of its head.
 */
// biome-ignore format: spots read best in rows
const CURVES = [
  [
    [0, 0], [0.34, 0.1], [0.68, 0.3], [0.78, 0.68], [0.5, 1.02], [0.12, 1.42],
    [0, 1.86], [0.2, 2.28], [0.42, 2.66], [0.3, 3.06], [-0.1, 3.3],
    [-0.62, 3.42], [-1.1, 3.66],
  ],
  [
    [0, 0], [-0.52, -0.36], [-1.04, -0.68], [-1.56, -0.78], [-2.1, -0.62],
    [-2.6, -0.3], [-3.1, 0.02], [-3.7, 0.1], [-4.3, 0.3], [-4.76, 0.8],
    [-5.06, 1.42], [-5.46, 1.96], [-6.1, 2.2],
  ],
] as const

const WHISKER_KNOTS = 13

/** The way from knot to knot along one of the curves. */
const WHISKER_WAYS: readonly (readonly Vec3[])[] = CURVES.map((dots) =>
  dots.map(([x, y], i): Vec3 => {
    const [fromX, fromY] = dots[i - 1] ?? [x, y]
    return unit([x - fromX || 1e-3, y - fromY, 0])
  })
)

export function whiskersOf(): StrandGroup[] {
  return SIDES.map((side) => ({
    place: 'head',
    grows: 'whiskers',
    plans: [
      {
        root: [LIP.koi[0], LIP.koi[1], side * LIP.koi[2]],
        way: unit([0.75, -0.35, side]),
        tip: unit([-1, 0.25, side * 0.3]),
        length: side < 0 ? 5.4 : 6.6,
        knots: WHISKER_KNOTS,
        firm: 0.8,
        drag: 3.4,
      },
    ],
  }))
}

export function beardOf(seed: number): StrandGroup[] {
  return SIDES.map((side) => ({
    place: 'jaw',
    grows: 'mane',
    plans: Array.from({ length: 4 }, (_, i) => ({
      ...growingTo(
        [1.22 - 0.12 * i, -2.05 + 0.08 * i, side * (0.02 + 0.07 * i)],
        [0.55, -0.28, 0]
      ),
      way: unit([-0.35 - 0.12 * i, -1, side * 0.12]),
      tip: unit([-1, -0.3, side * 0.08]),
      length: (1.0 - 0.1 * i) * (0.7 + 0.6 * chance(seed + i * 2.3 + side)),
      knots: 6,
      firm: 0.4,
      drag: 3,
    })),
  }))
}

const PECTORAL_RAYS = 7
const PELVIC_RAYS = 4
const TAIL_RAYS = 11

/** Rays of a fin. `aimStrands` opens and shuts them. */
export function finsOf(): StrandGroup[] {
  const fan = (
    leg: number,
    rays: number,
    length: number,
    side: number,
    [out, low]: readonly [number, number]
  ): StrandGroup => ({
    place: { leg },
    grows: 'fins',
    plans: Array.from({ length: rays }, (_, i) => {
      const share = i / (rays - 1)
      return {
        root: [0.12 - share * 0.24, -low, side * (out - share * 0.05)],
        way: unit([-0.4, -0.1, side]),
        tip: unit([-1, 0, side * 0.4]),
        length:
          length * (0.62 + 0.38 * Math.sin((0.25 + share * 0.6) * Math.PI)),
        knots: 7,
        firm: 0.5,
        drag: 6,
      }
    }),
  })
  return [
    fan(0, PECTORAL_RAYS, 1.15, -1, [0.5, 0.12]),
    fan(1, PECTORAL_RAYS, 1.15, 1, [0.5, 0.12]),
    fan(2, PELVIC_RAYS, 0.62, 1, [0.4, 0.12]),
    fan(3, PELVIC_RAYS, 0.62, -1, [0.4, 0.12]),
  ]
}

export function tailOf(): StrandGroup {
  return {
    place: 'tail',
    grows: 'tail',
    plans: Array.from({ length: TAIL_RAYS }, (_, i) => {
      const open = (i / (TAIL_RAYS - 1)) * 2 - 1
      const fork = Math.abs(open)
      return {
        root: [0.08, open * 0.03, open * 0.09],
        way: unit([-1, open * 0.36, open * 0.9]),
        tip: unit([-1, open * 0.1, open * 0.24]),
        length: 0.92 + 0.85 * fork ** 1.3,
        knots: 8,
        firm: 0.3,
        drag: 5,
      }
    }),
  }
}

/** Points everything soft where it grows, for how grown he is and how he moves. */
export function aimStrands(
  group: StrandGroup,
  growth: Growth,
  bearing: Bearing
) {
  if (group.grows === 'whiskers') aimWhisker(group, growth.skull)
  if (group.grows === 'fins') aimFin(group, bearing)
  if (group.grows !== 'mane') return
  const share = group.place === 'jaw' ? growth.skull : growth.mane
  for (const plan of group.plans) {
    if (plan.grows) plan.root = blend(...plan.grows, share)
  }
}

const sideOf = ({ plans }: StrandGroup) => Math.sign(plans[0]?.root[2] ?? 1)

/** The rays of a fin: open in a glide, shut in a sprint. */
function aimFin(group: StrandGroup, { spread, steer }: Bearing) {
  const side = sideOf(group)
  const open = clamp(spread + steer * side * 0.45)
  for (const [i, plan] of group.plans.entries()) {
    const share = i / (group.plans.length - 1)
    const angle = mix(0.16, mix(1.5, 0.35, share), mix(0.25, 1, open))
    const lag = angle * 0.62
    plan.way = [-Math.cos(angle), -0.16 + 0.1 * share, side * Math.sin(angle)]
    plan.tip = [-Math.cos(lag), -0.05, side * Math.sin(lag)]
  }
}

/** Short feelers to both sides on a koi, two drawn curves on a dragon. */
function aimWhisker(group: StrandGroup, skull: number) {
  const side = sideOf(group)
  const drawn = WHISKER_WAYS[side < 0 ? 0 : 1] ?? []
  const [x, y, z] = blend(LIP.koi, LIP.dragon, skull)
  for (const plan of group.plans) {
    plan.root = [x, y, side * z]
    plan.ways = drawn.map((way, i) =>
      unit(blend(feelerWay(side, i / (drawn.length - 1)), way, skull))
    )
  }
}

function feelerWay(side: number, share: number): Vec3 {
  const bend = Math.sin(share * 5.4)
  return unit([
    mix(0.62, -1, Math.min(1, share * 1.5)),
    bend * 0.2,
    side * mix(1, 0.16 + 0.5 * bend, Math.min(1, share * 1.7)),
  ])
}
