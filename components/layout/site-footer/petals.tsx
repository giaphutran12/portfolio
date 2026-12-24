'use client'

import { useEffect, useRef } from 'react'
import { prefersStillness } from '@/lib/climb-start'
import { everyFrame, fitCanvas, onResize } from './canvas'
import s from './details.module.css'
import { FLOORS, type Floor } from './fallen'
import { PetalFall } from './falling'
import { PetalPainter } from './petal-paint'
import { shapeNow } from './screen'

const SHARPEST = 2
const WIDEST = 2048
const CALM_PETALS = Array.from({ length: 90 }, (_, petal) => petal)

const fall = new PetalFall()

const floorNow = () => FLOORS[shapeNow()]

class PetalStage {
  private readonly isCalm = prefersStillness()
  private readonly stopFitting: () => void

  constructor(
    private readonly ground: PetalPainter,
    private readonly air: PetalPainter
  ) {
    this.stopFitting = onResize(ground.canvas, () => this.fit())
    ground.canvas.addEventListener('contextrestored', this.drawAll)
  }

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
    fitCanvas(this.air.canvas, box, SHARPEST, WIDEST)
    if (fitCanvas(box, box, SHARPEST, WIDEST)) this.drawAll()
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

export function Petals({ isFalling }: { isFalling: boolean }) {
  const floorRef = useRef<HTMLCanvasElement>(null)
  const airRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<PetalStage>(null)

  useEffect(() => {
    const ground = floorRef.current?.getContext('2d')
    const air = airRef.current?.getContext('2d')
    if (!(ground && air)) {
      console.warn('footer: no canvas here, no petals fall')
      return
    }
    const stage = new PetalStage(
      new PetalPainter(ground),
      new PetalPainter(air)
    )
    stageRef.current = stage
    return () => {
      stage.end()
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
