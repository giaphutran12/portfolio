import type { Point } from '@/components/effects/koi/shared/numbers'
import { inWindow } from './fall-camera'
import type { FallScene } from './fall-scene'
import { headDistanceAt } from './fall-story'

const STRIDE = 86
const JOINING = 0.029
const LEAP = 170

const headAt = (scene: FallScene, at: number): Point =>
  inWindow(
    scene.fallPath.read(headDistanceAt(scene.fallPath, at)),
    scene.shotAt(at),
    scene.window
  )

export function limitStoryStep(
  scene: FallScene,
  at: number,
  { step, isLeaping }: { step: number; isLeaping: boolean }
): number {
  const joins = scene.headOff * JOINING
  const most = isLeaping ? LEAP : Math.max(STRIDE / 3, STRIDE - joins)
  const from = headAt(scene, at)
  let share = 1
  for (let round = 0; round < 16; round++) {
    const to = headAt(scene, at + step * share)
    const far = Math.hypot(to.x - from.x, to.y - from.y)
    if (far <= most) break
    share *= (most / far) * 0.98
  }
  return step * share
}
