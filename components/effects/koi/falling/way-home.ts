import type { Flight } from '@/components/effects/koi/flying/flight'
import { shortestTurnPath } from '@/components/effects/koi/motion/shortest-turn-path'
import { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'

import type { FallScene } from './fall-scene'

const FASTEST_HOME = 4900
const SINKS = 0.55
const HOMEWARD = 1.7

const level = ([x, y]: Vec): Vec => [x, y, 0]

export class WayHome {
  private readonly flight: Flight
  private readonly fallScene: FallScene
  private path: SmoothPath | null = null
  private perspectives: readonly number[] = []
  private from = 0
  private perspectiveAtStart = 1

  constructor(flight: Flight, scene: FallScene) {
    this.flight = flight
    this.fallScene = scene
  }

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
    flight.speed = Math.min(flight.speed, FASTEST_HOME)
    flight.startWayHome(fallScene.lastScale)
    this.perspectiveAtStart = flight.perspectiveHere
    return true
  }

  shift(along: number) {
    this.flight.shift(0, along)
    this.path?.shift(0, along)
  }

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

  follow(at: number): boolean {
    const { flight, path, from } = this
    if (!path) return false
    const hurry = rise(0.95, 0.5, at)
    const share = flight.follow(TICK, path, {
      speed: mix(3400, FASTEST_HOME, hurry),
      eager: mix(3, 16, hurry),
      jaw: 0.3,
      nimble: mix(3.2, 11, hurry),
    })
    this.fadeIntoScene(share)
    flight.isOnFallPath = share > from && share < 1
    return share >= 1
  }

  private fadeIntoScene(share: number) {
    const { flight, perspectives, from } = this
    const place = clamp((share - from) / (1 - from)) * (perspectives.length - 1)
    const away = rise(0, from, share)
    flight.flightBlend = Math.min(flight.flightBlend, 1 - away)
    flight.perspectiveNow = mix(
      this.perspectiveAtStart,
      perspectives[Math.round(place)] ?? 1,
      away
    )
  }
}
