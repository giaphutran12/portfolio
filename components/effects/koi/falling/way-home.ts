import type { Flight } from '@/components/effects/koi/flying/flight'
import { shortestTurnPath } from '@/components/effects/koi/motion/shortest-turn-path'
import { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'

import type { FallScene } from './fall-scene'

/** Quickest way home, in pixels a second. */
const FASTEST_HOME = 4900
/** On this share of the way home it comes down to the depth of the rail. */
const SINKS = 0.55
/** Its turns on the way home, against the tightest bend of a dive. */
const HOMEWARD = 1.7

const level = ([x, y]: Vec): Vec => [x, y, 0]

/** The reader goes back up: he flies onto his track, and along it. */
export class WayHome {
  private readonly flight: Flight
  private readonly fallScene: FallScene
  /** The designed way of the flight home. */
  private path: SmoothPath | null = null
  private perspectives: readonly number[] = []
  /** The share of the ride after which he is on the rail. */
  private from = 0
  /** How near he was when he set out for home. */
  private perspectiveAtStart = 1

  constructor(flight: Flight, scene: FallScene) {
    this.flight = flight
    this.fallScene = scene
  }

  /** Lays the way in the window as it is now. False when there is none. */
  begin(top: number): boolean {
    const { flight, fallScene } = this
    const way = fallScene.pointsHome(top)
    this.perspectives = way.map(({ perspective }) => perspective)
    const track = way.map(({ x, y, z }): Vec => [x, y, z])
    const [first, second] = track
    if (!(first && second)) return false
    const [x, y] = first
    const heading = Math.atan2(second[1] - y, second[0] - x)
    const wide = flight.tightest * HOMEWARD
    const there = shortestTurnPath(flight, { x, y, heading }, wide)
    const flat = new SmoothPath([flight.spot, ...there, ...track.map(level)])
    this.from = 1 - new SmoothPath(track.map(level)).length / flat.length
    this.path = new SmoothPath(this.sinking([flight.spot, ...there, ...track]))
    /** Out of a dive it may come far faster than it can follow its track. */
    flight.speed = Math.min(flight.speed, FASTEST_HOME)
    flight.startWayHome(fallScene.lastScale)
    this.perspectiveAtStart = flight.perspectiveHere
    return true
  }

  /** The window moves, and the way with it. */
  shift(along: number) {
    this.flight.shift(0, along)
    this.path?.shift(0, along)
  }

  /** From the height it flies at into the depth of the rail, little by little. */
  private sinking(way: readonly Vec[]): Vec[] {
    const from = this.flight.z
    let far = 0
    const passed = way.map(([x, y], i) => {
      const [lastX, lastY] = way[i - 1] ?? [x, y]
      far += Math.hypot(x - lastX, y - lastY)
      return far
    })
    return way.map(([x, y, z], i): Vec => {
      const share = rise(0, SINKS, (passed[i] ?? 0) / far)
      return [x, y, mix(from, z, share)]
    })
  }

  /** True once he is on the rail again and the scene goes on, backwards. */
  follow(at: number): boolean {
    const { flight, path, perspectives, from } = this
    if (!path) return false
    /** The farther the reader is ahead, the more it hurries. */
    const hurry = rise(0.95, 0.5, at)
    const share = flight.follow(TICK, path, {
      speed: mix(3400, FASTEST_HOME, hurry),
      eager: mix(3, 16, hurry),
      jaw: 0.3,
      nimble: mix(3.2, 11, hurry),
    })
    const place = clamp((share - from) / (1 - from)) * (perspectives.length - 1)
    /** The far loops are small, so it flies away and is as small as they are. */
    const away = rise(0, from, share)
    flight.flightBlend = Math.min(flight.flightBlend, 1 - away)
    flight.perspectiveNow = mix(
      this.perspectiveAtStart,
      perspectives[Math.round(place)] ?? 1,
      away
    )
    flight.isOnFallPath = share > from && share < 1
    return share >= 1
  }
}
