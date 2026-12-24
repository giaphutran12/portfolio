import { REST, REST_TOES } from '@/components/effects/koi/body/leg-skeleton'
import {
  LEG_SCALE,
  type Shape,
} from '@/components/effects/koi/drawing/packed-shapes'
import type { Vec } from '@/components/effects/koi/drawing/sculpt/clay'
import { normalsOf, type RawMesh, tidy } from './glb'
import { opennessOf } from './shade'

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
const rise = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** How far a point is from a bone, and where along it. */
function near(point: Vec, a: Vec, b: Vec) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
  const p = [point[0] - a[0], point[1] - a[1], point[2] - a[2]] as const
  const at =
    (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) /
    (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
  const t = clamp(at)
  return {
    at,
    far: Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t),
  }
}

interface Tie {
  a: number
  b: number
  /** Share of the second bone. */
  share: number
}

function tieOf(point: Vec): Tie {
  let best: Tie | null = null
  let least = 0.17
  for (const [i, [root, knuckle, tip]] of REST_TOES.entries()) {
    const toe = near(point, root, knuckle)
    const claw = near(point, knuckle, tip)
    const isClaw = claw.at > 0.12 && claw.far < toe.far + 0.03
    const far = Math.min(toe.far, claw.far)
    if (far >= least || (toe.at < 0.02 && !isClaw)) continue
    least = far
    best = isClaw
      ? { a: 3 + i, b: 7 + i, share: rise(0.12, 0.2, claw.at) }
      : { a: 2, b: 3 + i, share: rise(0.0, 0.42, toe.at) }
  }
  if (best) return best
  const shin = near(point, REST.knee, REST.ankle)
  const foot = near(point, REST.ankle, REST.palm)
  const thigh = near(point, REST.hip, REST.knee)
  if (foot.far < shin.far + 0.02 || shin.at > 0.98) {
    return { a: 1, b: 2, share: rise(0.72, 1.12, shin.at) }
  }
  const bend = shin.at * 0.71 - (1 - thigh.at) * 1.19
  return { a: 0, b: 1, share: rise(-0.36, 0.34, bend) }
}

export interface LegBake {
  shape: Shape
  points: Vec[]
  ties: Tie[]
}

export function bakeLeg(raw: RawMesh): LegBake {
  const normals = normalsOf(raw)
  const { order, corners } = tidy(raw.triangles)
  const open = opennessOf(raw, normals, 0.5)
  const folds = new Int8Array(order.length)
  const count = order.length
  const spots = new Int16Array(count * 3)
  const skins = new Int8Array(count * 4)
  const bones = new Int8Array(count * 2)
  const points: Vec[] = []
  const ties: Tie[] = []
  for (const [i, corner] of order.entries()) {
    const point = raw.points[corner] ?? [0, 0, 0]
    const way = normals[corner] ?? [0, 1, 0]
    const tie = tieOf(point)
    folds[i] = Math.round((open[corner] ?? 1) * 127)
    points.push(point)
    ties.push(tie)
    for (const axis of [0, 1, 2] as const) {
      spots[i * 3 + axis] = Math.round(point[axis] * LEG_SCALE)
      skins[i * 4 + axis] = Math.round(way[axis] * 127)
    }
    skins[i * 4 + 3] = Math.round(tie.share * 127)
    bones[i * 2] = tie.a
    bones[i * 2 + 1] = tie.b
  }
  return {
    points,
    ties,
    shape: {
      count,
      corners: new Uint16Array(corners),
      columns: [
        { wide: 3, data: spots },
        { wide: 4, data: skins },
        { wide: 2, data: bones },
        { wide: 1, data: folds },
      ],
    },
  }
}
