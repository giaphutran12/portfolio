import { clamp } from '@/components/effects/koi/shared/numbers'
import { type Span, World } from './world'

/**
 * The same story on a page that climbs. The reader comes to the fall from below,
 * so the scene starts at the lower end of its span and `travel` runs up the
 * page: it is less than 0.
 */
export class ClimbingWorld extends World {
  /** Heights below the fall are those of the page. */
  override waterHeightOf(y: number): number {
    const { span } = this
    return span ? y + clamp(span.start - y, 0, -span.travel) : y
  }
}

/** Where the scene begins for the reader, and which way it is played. */
export function spanOf(
  climbs: boolean,
  { top, travel }: { top: number; travel: number }
): Span {
  return climbs
    ? { start: top + travel, travel: -travel }
    : { start: top, travel }
}
