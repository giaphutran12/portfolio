import { REST, REST_TOES } from '@/components/effects/koi/body/leg-skeleton'
import {
  LEG_SCALE,
  type Shape,
} from '@/components/effects/koi/drawing/packed-shapes'
import { rise } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { asByte, shortColumn, wholeColumn } from './columns'
import { nearestOnLine, ORIGIN } from './geometry'
import { normalsOf, type RawMesh, tidy } from './glb'
import { opennessOf } from './shade'

const LIGHT_REACH = 0.5
const TOE_IS_WITHIN = 0.17
const THIGH = 0
const SHIN = 1
const FOOT = 2
const FIRST_TOE = 3
const FIRST_CLAW = FIRST_TOE + REST_TOES.length

interface Tie {
  bones: readonly [number, number]
  shareOfSecond: number
}

function toeTieOf(point: Vec): Tie | null {
  let best: Tie | null = null
  let least = TOE_IS_WITHIN
  for (const [i, [root, knuckle, tip]] of REST_TOES.entries()) {
    const toe = nearestOnLine(point, root, knuckle)
    const claw = nearestOnLine(point, knuckle, tip)
    const isClaw = claw.shareAlong > 0.12 && claw.distance < toe.distance + 0.03
    const isOnFoot = toe.shareAlong < 0.02 && !isClaw
    const distance = Math.min(toe.distance, claw.distance)
    if (distance >= least || isOnFoot) continue
    least = distance
    best = isClaw
      ? {
          bones: [FIRST_TOE + i, FIRST_CLAW + i],
          shareOfSecond: rise(0.12, 0.2, claw.shareAlong),
        }
      : {
          bones: [FOOT, FIRST_TOE + i],
          shareOfSecond: rise(0, 0.42, toe.shareAlong),
        }
  }
  return best
}

function limbTieOf(point: Vec): Tie {
  const thigh = nearestOnLine(point, REST.hip, REST.knee)
  const shin = nearestOnLine(point, REST.knee, REST.ankle)
  const foot = nearestOnLine(point, REST.ankle, REST.palm)
  const isBelowShin =
    foot.distance < shin.distance + 0.02 || shin.shareAlong > 0.98
  if (isBelowShin) {
    return {
      bones: [SHIN, FOOT],
      shareOfSecond: rise(0.72, 1.12, shin.shareAlong),
    }
  }
  const pastKnee = shin.shareAlong * 0.71 - (1 - thigh.shareAlong) * 1.19
  return { bones: [THIGH, SHIN], shareOfSecond: rise(-0.36, 0.34, pastKnee) }
}

export function bakeLeg(mesh: RawMesh): Shape {
  const normals = normalsOf(mesh)
  const openness = opennessOf(mesh, normals, LIGHT_REACH)
  const { order, corners } = tidy(mesh.triangles)
  const points = order.map((corner) => mesh.points[corner] ?? ORIGIN)
  const ties = points.map((point) => toeTieOf(point) ?? limbTieOf(point))
  const waysAndShares = order.map((corner, i) =>
    [...(normals[corner] ?? ORIGIN), ties[i]?.shareOfSecond ?? 0].map(asByte)
  )
  return {
    count: order.length,
    corners: new Uint16Array(corners),
    columns: [
      shortColumn(points, LEG_SCALE),
      wholeColumn(waysAndShares),
      wholeColumn(ties.map(({ bones }) => bones)),
      wholeColumn(order.map((corner) => [asByte(openness[corner] ?? 1)])),
    ],
  }
}
