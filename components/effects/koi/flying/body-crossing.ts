import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import type { Motion } from '@/components/effects/koi/motion/flight-motion'
import { springSpeed } from '@/components/effects/koi/shared/easing'
import { clamp } from '@/components/effects/koi/shared/numbers'
import { STRIDE_PX, type TrackPoint } from './flown-track'

const HEAD = 0.9
const RISE_PULL = 90
const SINK_PULL = 5

const FORESIGHT = 0.6
const LOOKS = 9
const NECK = 6
const AIR = 1.25
const REACH = 1.5
const EVERY = 3

export class BodyCrossing {
  height = 0
  private riseSpeed = 0

  begin() {
    this.height = 0
    this.riseSpeed = 0
  }

  rise(seconds: number, wanted: number, isLeaving: boolean) {
    const isFirm = isLeaving || wanted > this.height
    const pull = isFirm ? RISE_PULL : SINK_PULL
    this.riseSpeed = springSpeed(
      wanted - this.height,
      this.riseSpeed,
      pull,
      seconds
    )
    this.height += this.riseSpeed * seconds
  }
}

export function heightOver(
  motion: Motion,
  track: readonly TrackPoint[],
  animalBody: AnimalBody,
  asidePx: number
): number {
  const { length } = animalBody
  const half = Math.max(animalBody.halfAt(0.1), animalBody.unit * HEAD)
  const first = Math.ceil((half * NECK) / STRIDE_PX)
  const last = Math.min(track.length, Math.floor(length / STRIDE_PX))
  const tick = FORESIGHT / (LOOKS - 1)
  let highest = 0
  let { x, y, heading } = motion
  for (let look = 0; look < LOOKS; look++) {
    for (let i = first; i < last; i += EVERY) {
      const spot = track[i]
      if (!spot) continue
      const both = half + animalBody.halfAt(clamp((i * STRIDE_PX) / length))
      const headX = x - Math.sin(heading) * asidePx
      const headY = y + Math.cos(heading) * asidePx
      if (Math.hypot(spot.x - headX, spot.y - headY) > both * REACH) continue
      highest = Math.max(highest, spot.z + both * AIR)
    }
    heading += motion.turnSpeed * tick
    x += Math.cos(heading) * motion.speed * tick
    y += Math.sin(heading) * motion.speed * tick
  }
  return highest
}
