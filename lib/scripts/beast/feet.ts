import {
  boneAxes,
  type Drawn,
  FOOT,
  LEGS,
  MESH,
  type RestLeg,
  restLeg,
  seenFrom,
} from '@/components/effects/koi/beast/leg'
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

/**
 * Lays the modelled foot over the four drawn feet, and prints the turns that
 * belong into `LEGS`: `bun lib/scripts/beast/feet.ts`.
 */
/**
 * Turns the modelled foot so its toes lie over the drawn ones as well as they
 * can. Which toe is which is found by trying.
 */
function fitFoot(rest: RestLeg, { ankle, toes }: Drawn, wide: number): Axes {
  const wanted = toes.map(([pad, tip]) => ({
    pad: take(pad, ankle),
    tip: take(tip, ankle),
  }))
  const own = rest.toes.map(({ knuckle, tip }) => ({
    pad: take(knuckle, rest.ankle),
    tip: take(tip, rest.ankle),
  }))
  let best: Axes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  let least = Number.POSITIVE_INFINITY
  const cost = (axes: Axes): number => {
    const seen = own.map(({ pad, tip }) => ({
      pad: into(axes, pad),
      tip: into(axes, tip),
    }))
    let sum = 0
    for (const order of ORDERS) {
      let here = 0
      for (const [i, at] of order.entries()) {
        const mine = seen[i]
        const its = wanted[at]
        if (!(mine && its)) continue
        for (const part of ['pad', 'tip'] as const) {
          here +=
            (mine[part][0] * wide - its[part][0]) ** 2 +
            (mine[part][1] * wide - its[part][1]) ** 2
        }
      }
      sum = sum === 0 ? here : Math.min(sum, here)
    }
    return sum
  }
  const turnOf = (a: number, b: number, c: number): Axes => {
    const x: Vec3 = [
      Math.cos(a) * Math.cos(b),
      Math.sin(a) * Math.cos(b),
      Math.sin(b),
    ]
    const flat = across([-Math.sin(a), Math.cos(a), 0], x)
    const y = spin(flat, x, c)
    return [x, y, cross(x, y)]
  }
  let spot = [0, 0, 0]
  for (let a = 0; a < 18; a++) {
    for (let b = -3; b <= 3; b++) {
      for (let c = 0; c < 18; c++) {
        const at = [a * 0.349, b * 0.4, c * 0.349]
        const axes = turnOf(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0)
        const now = cost(axes)
        if (now < least) {
          least = now
          best = axes
          spot = at
        }
      }
    }
  }
  for (let step = 0.18; step > 0.004; step *= 0.7) {
    for (let k = 0; k < 24; k++) {
      const at = spot.map((v, i) =>
        i === (k >> 1) % 3 ? v + (k % 2 ? step : -step) : v
      )
      const axes = turnOf(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0)
      const now = cost(axes)
      if (now < least) {
        least = now
        best = axes
        spot = at
      }
    }
  }
  return best
}

const ORDERS: readonly (readonly number[])[] = [0, 1, 2, 3].flatMap((a) =>
  [0, 1, 2, 3].flatMap((b) =>
    [0, 1, 2, 3].flatMap((c) => {
      const d = 6 - a - b - c
      return new Set([a, b, c, d]).size === 4 && d >= 0 && d < 4
        ? [[a, b, c, d]]
        : []
    })
  )
)

for (const { name, flank, thick, drawn } of LEGS) {
  const rest = restLeg(-flank)
  const upper = take(drawn.knee, drawn.hip)
  const lower = take(drawn.ankle, drawn.knee)
  const foot = fitFoot(rest, drawn, MESH * thick * FOOT)
  const seen = seenFrom(boneAxes(lower, unit(cross(upper, lower))), foot)
  const rows = seen.map((axis) => axis.map((v) => Number(v.toFixed(4))))
  console.info(name, JSON.stringify(rows))
}
