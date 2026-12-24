import { clamp } from '@/components/effects/koi/shared/numbers'
import { type FallStretch, World } from './world'

export class ClimbingWorld extends World {
  override waterHeightOf(y: number): number {
    const { fallStretch } = this
    return fallStretch
      ? y + clamp(fallStretch.start - y, 0, -fallStretch.travel)
      : y
  }
}

export function fallStretchOf(
  climbs: boolean,
  { top, travel }: { top: number; travel: number }
): FallStretch {
  return climbs
    ? { start: top + travel, travel: -travel }
    : { start: top, travel }
}
