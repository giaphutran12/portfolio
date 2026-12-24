import type { Point } from '@/components/effects/koi/shared/numbers'
import type { Scene } from './fall-scene'
import { riddenAt } from './fall-story'

/** Farthest the head goes in a tick of the story, in pixels of the window. */
const STRIDE = 86
/** Most of its way onto the rail that it makes in one tick. */
const JOINING = 0.029
/** The same after the reader jumped somewhere else, not scrolled. */
const LEAP = 170

/** Where the story has the head at a moment, in pixels of the window. */
function headAt(scene: Scene, at: number): Point {
  const { rail, place, window: size } = scene
  const shot = scene.shotAt(at)
  rail.read(riddenAt(rail, at), place)
  return {
    x: (place.x - shot.x) * shot.zoom + size.width / 2,
    y: (place.y - shot.y) * shot.zoom + size.height / 2,
  }
}

/** So much of a step in the story that the head does not leap. */
export function inStride(
  scene: Scene,
  at: number,
  { step, isLeaping }: { step: number; isLeaping: boolean }
): number {
  /** While it still comes onto the rail, that moves the head as well. */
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
