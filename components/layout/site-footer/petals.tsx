'use client'

import { useEffect, useRef } from 'react'
import { everyFrame, fitCanvas, onResize } from './canvas'
import s from './details.module.css'
import { FLOORS, type Floor } from './fallen'
import { PetalFall } from './falling'
import { PetalPainter } from './petal-paint'
import { prefersStillness, shapeNow } from './screen'

/** The floor and the air are pictures of at most so many pixels across. */
const SHARPEST = 2
const WIDEST = 2048
/** With reduced motion nothing falls, and so many petals simply lie there. */
const CALM_PETALS = Array.from({ length: 90 }, (_, petal) => petal)

/** One for the whole visit: what fell still lies there when the scene is back. */
const fall = new PetalFall()

const floorNow = () => FLOORS[shapeNow()]

/** The petals on two canvases, one over the other: the floor and the air. */
class PetalStage {
  private readonly isCalm = prefersStillness()
  private readonly stopFitting: () => void

  private constructor(
    private readonly ground: PetalPainter,
    private readonly air: PetalPainter
  ) {
    this.stopFitting = onResize(ground.canvas, () => this.fit())
    ground.canvas.addEventListener('contextrestored', this.drawAll)
  }

  static on(ground: HTMLCanvasElement, air: HTMLCanvasElement) {
    const [below, above] = [PetalPainter.on(ground), PetalPainter.on(air)]
    if (below && above) return new PetalStage(below, above)
    console.warn('footer: no canvas here, no petals fall')
    return null
  }

  /** Lets them fall until what it returns is called. */
  run() {
    if (this.isCalm) return undefined
    return everyFrame((seconds) => {
      const floor = floorNow()
      const landed = fall.pass(seconds, floor.inAir)
      this.drawLying(landed, floor)
      this.drawAir(floor)
    })
  }

  end() {
    const { ground, air } = this
    this.stopFitting()
    ground.canvas.removeEventListener('contextrestored', this.drawAll)
    ground.canvas.width = 0
    air.canvas.width = 0
  }

  private fit() {
    const box = this.ground.canvas
    const emptied = [box, this.air.canvas].filter((canvas) =>
      fitCanvas(canvas, box, SHARPEST, WIDEST)
    )
    if (emptied.length > 0) this.drawAll()
  }

  private readonly drawAll = () => {
    const floor = floorNow()
    this.ground.clear()
    this.drawLying(this.isCalm ? CALM_PETALS : fall.lying, floor)
    if (!this.isCalm) this.drawAir(floor)
    console.info(`footer: ${fall.lying.size} petals on the floor`)
  }

  private drawLying(petals: Iterable<number>, floor: Floor) {
    for (const petal of petals) this.ground.draw(petal, 1, floor)
  }

  private drawAir(floor: Floor) {
    this.air.clear()
    for (const { petal, since, lasts } of fall.air) {
      this.air.draw(petal, since / lasts, floor)
    }
  }
}

/**
 * Petals fall around the cross, land softly and stay as they landed. For each
 * one that lands a new one comes from above. A reload sweeps the floor.
 */
export function Petals({ isFalling }: { isFalling: boolean }) {
  const floorRef = useRef<HTMLCanvasElement>(null)
  const airRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<PetalStage>(null)

  useEffect(() => {
    if (!(floorRef.current && airRef.current)) return
    const stage = PetalStage.on(floorRef.current, airRef.current)
    stageRef.current = stage
    return () => {
      stage?.end()
      stageRef.current = null
    }
  }, [])

  useEffect(() => {
    return isFalling ? stageRef.current?.run() : undefined
  }, [isFalling])

  return (
    <div className={s.petals}>
      <canvas ref={floorRef} />
      <canvas ref={airRef} />
    </div>
  )
}
