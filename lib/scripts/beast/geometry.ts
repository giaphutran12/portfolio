import { plus } from '@/components/effects/koi/shared/frame'
import { clamp } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'

export const ORIGIN: Vec = [0, 0, 0]

export const minus = (a: Vec, b: Vec): Vec => plus(a, b, -1)

export const lengthOf = ([x, y, z]: Vec) => Math.hypot(x, y, z)

export function nearestOnLine(
  [x, y, z]: Vec,
  [startX, startY, startZ]: Vec,
  [endX, endY, endZ]: Vec
) {
  const lineX = endX - startX
  const lineY = endY - startY
  const lineZ = endZ - startZ
  const dx = x - startX
  const dy = y - startY
  const dz = z - startZ
  const shareAlong =
    (dx * lineX + dy * lineY + dz * lineZ) /
    (lineX * lineX + lineY * lineY + lineZ * lineZ)
  const share = clamp(shareAlong)
  const distance = Math.hypot(
    dx - lineX * share,
    dy - lineY * share,
    dz - lineZ * share
  )
  return { shareAlong, distance }
}
