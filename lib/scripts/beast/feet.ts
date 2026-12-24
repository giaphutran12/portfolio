import { FOOT, MESH } from '@/components/effects/koi/body/leg'
import { type Drawn, LEGS } from '@/components/effects/koi/body/leg-drawings'
import {
  boneAxes,
  type RestLeg,
  restLeg,
  seenFrom,
} from '@/components/effects/koi/body/leg-skeleton'
import {
  type Axes,
  across,
  cross,
  into,
  spin,
  take,
  unit,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'

type Turn = readonly [aroundZ: number, tilt: number, roll: number]
type ToeEnds = readonly (readonly [pad: Vec3, tip: Vec3])[]

const TOE_NUMBERS = [0, 1, 2, 3]
const FINEST_STEP_RADIANS = 0.004
const FIRST_STEP_RADIANS = 0.18
const TRIES_EACH_STEP = 24

const ROUGH_TURNS: readonly Turn[] = Array.from({ length: 18 }, (_, a) =>
  Array.from({ length: 7 }, (_, b) =>
    Array.from(
      { length: 18 },
      (_, c): Turn => [a * 0.349, (b - 3) * 0.4, c * 0.349]
    )
  )
).flat(2)

const TOE_ORDERS: readonly (readonly number[])[] = TOE_NUMBERS.flatMap((a) =>
  TOE_NUMBERS.flatMap((b) =>
    TOE_NUMBERS.flatMap((c) =>
      TOE_NUMBERS.map((d) => [a, b, c, d]).filter(
        (order) => new Set(order).size === TOE_NUMBERS.length
      )
    )
  )
)

function axesOf([aroundZ, tilt, roll]: Turn): Axes {
  const x: Vec3 = [
    Math.cos(aroundZ) * Math.cos(tilt),
    Math.sin(aroundZ) * Math.cos(tilt),
    Math.sin(tilt),
  ]
  const flat = across([-Math.sin(aroundZ), Math.cos(aroundZ), 0], x)
  const y = spin(flat, x, roll)
  return [x, y, cross(x, y)]
}

const seenFromAnkle = (toes: ToeEnds, ankle: Vec3): ToeEnds =>
  toes.map(([pad, tip]) => [take(pad, ankle), take(tip, ankle)])

const squaredGap = (a: Vec3, b: Vec3, scale: number) =>
  (a[0] * scale - b[0]) ** 2 + (a[1] * scale - b[1]) ** 2

function missInOrder(
  own: ToeEnds,
  wanted: ToeEnds,
  order: readonly number[],
  scale: number
): number {
  let miss = 0
  for (const [i, at] of order.entries()) {
    const [mine, drawn] = [own[i], wanted[at]]
    if (!(mine && drawn)) continue
    miss += squaredGap(mine[0], drawn[0], scale)
    miss += squaredGap(mine[1], drawn[1], scale)
  }
  return miss
}

/**
 * Turns the modelled foot so its toes lie over the drawn ones as well as they
 * can. Which toe is which is found by trying.
 */
function fitFoot(rest: RestLeg, drawn: Drawn, scale: number): Axes {
  const wanted = seenFromAnkle(drawn.toes, drawn.ankle)
  const own = seenFromAnkle(
    rest.toes.map(({ knuckle, tip }) => [knuckle, tip]),
    rest.ankle
  )
  let best: Turn = [0, 0, 0]
  let least = Number.POSITIVE_INFINITY
  const keepIfCloser = (turn: Turn) => {
    const axes = axesOf(turn)
    const turned: ToeEnds = own.map(([pad, tip]) => [
      into(axes, pad),
      into(axes, tip),
    ])
    const miss = Math.min(
      ...TOE_ORDERS.map((order) => missInOrder(turned, wanted, order, scale))
    )
    if (miss >= least) return
    least = miss
    best = turn
  }
  ROUGH_TURNS.forEach(keepIfCloser)
  for (let step = FIRST_STEP_RADIANS; step > FINEST_STEP_RADIANS; step *= 0.7) {
    for (let k = 0; k < TRIES_EACH_STEP; k++) {
      keepIfCloser(nudged(best, (k >> 1) % 3, k % 2 ? step : -step))
    }
  }
  return axesOf(best)
}

const nudged = (turn: Turn, part: number, by: number) =>
  turn.map((angle, i) => (i === part ? angle + by : angle)) as unknown as Turn

/**
 * Lays the modelled foot over the four drawn feet, and prints the turns that
 * belong into `LEGS`: `bun lib/scripts/beast/feet.ts`.
 */
for (const { name, flank, thick, drawn } of LEGS) {
  const rest = restLeg(-flank)
  const upper = take(drawn.knee, drawn.hip)
  const lower = take(drawn.ankle, drawn.knee)
  const foot = fitFoot(rest, drawn, MESH * thick * FOOT)
  const seen = seenFrom(boneAxes(lower, unit(cross(upper, lower))), foot)
  const rows = seen.map((axis) => axis.map((v) => Number(v.toFixed(4))))
  console.info(name, JSON.stringify(rows))
}
