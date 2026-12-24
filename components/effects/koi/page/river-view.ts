import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import type { FallView } from '@/components/effects/koi/water/water-strokes'
import type { World } from '@/components/effects/koi/world/world'

/** The page as a river: which way it is read, and how large the window is. */
export interface RiverPage {
  climbs: boolean
  width: number
  height: number
}

/** The fall, as the camera of the scene sees it. Null while it is far off. */
export function fallViewOf(
  world: World,
  { climbs, width, height }: RiverPage
): FallView | null {
  const { fallStretch, view, fallScene, storyProgress } = world
  if (!fallStretch || world.isFlying) return null
  const { start } = fallStretch
  const left = (start - view.top) * (climbs ? -1 : 1)
  if (left > height * 1.25) return null
  const top = climbs ? Math.min(start, view.top) : Math.max(start, view.top)
  /** From below all of the fall is in sight, from above its lip comes first. */
  const near = climbs ? 1 : rise(0.55, 0, left / height)
  const isInFall = world.activity === 'scene'
  return {
    shot: fallScene.shotAt(isInFall ? storyProgress : 0),
    origin: [width / 2, top + height / 2],
    roof: start + mix(30, -420, near),
    dry: isInFall ? rise(0.35, 0.5, storyProgress) : 0,
  }
}

/** The river grows from `least` at the hero to all of it at the fall. */
export function riverStrengthOf(
  world: World,
  { climbs, height }: RiverPage,
  least: number
): number {
  const { fall, height: page } = world.river.bed
  const { top } = world.view
  if (!fall || (climbs ? top < fall.top : top > fall.bottom)) return 0
  const start = page - height * 1.5
  const grown = climbs
    ? (start - top) / (start - fall.bottom)
    : (top - height * 0.5) / (fall.top - height)
  const { activity, storyProgress } = world
  const left = activity === 'scene' ? rise(0.42, 0.28, storyProgress) : 1
  return Math.max(clamp(grown) ** 0.8, least) * left
}
