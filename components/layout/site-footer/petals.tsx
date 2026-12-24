'use client'

import { useEffect, useRef } from 'react'
import s from './details.module.css'
import { FLOORS } from './fallen'
import { petalFall } from './falling'
import { petalPainter } from './petal-paint'
import { WIDE } from './wide'

/** The floor and the air are pictures of at most so many pixels across. */
const SHARPEST = 2
const WIDEST = 2048
const LONGEST_TICK = 0.05
/** With reduced motion nothing falls, and so many petals simply lie there. */
const CALM = 90

/** One for the whole visit: what fell still lies there when the scene is back. */
const fall = petalFall()

const floorNow = () => FLOORS[window.matchMedia(WIDE).matches ? 'wide' : 'tall']

/** Puts the petals on two canvases, one over the other: the floor and the air. */
function petalStage(
  floorCanvas: HTMLCanvasElement,
  airCanvas: HTMLCanvasElement
) {
  const floorPainter = petalPainter(floorCanvas)
  const airPainter = petalPainter(airCanvas)
  if (!(floorPainter && airPainter)) {
    console.warn('footer: no canvas here, no petals fall')
    return null
  }
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const drawAir = () => {
    const floor = floorNow()
    airPainter.clear()
    for (const { petal, since, lasts } of fall.air) {
      airPainter.falling(petal, since / lasts, floor)
    }
  }

  const drawAll = () => {
    const floor = floorNow()
    floorPainter.clear()
    const lying = isCalm
      ? Array.from({ length: CALM }, (_, i) => i)
      : fall.lying
    for (const petal of lying) floorPainter.lying(petal, floor)
    if (!isCalm) drawAir()
    console.info(`footer: ${fall.lying.size} petals on the floor`)
  }

  /** A canvas that changes its size is empty, so it is filled again at once. */
  const fit = () => {
    const { clientWidth, clientHeight } = floorCanvas
    if (!(clientWidth && clientHeight)) return
    const sharp = Math.min(
      window.devicePixelRatio,
      SHARPEST,
      WIDEST / clientWidth
    )
    const width = Math.round(clientWidth * sharp)
    const height = Math.round(clientHeight * sharp)
    if (floorCanvas.width === width && floorCanvas.height === height) return
    for (const canvas of [floorCanvas, airCanvas]) {
      canvas.width = width
      canvas.height = height
    }
    drawAll()
  }
  const resizer = new ResizeObserver(fit)
  resizer.observe(floorCanvas)
  floorCanvas.addEventListener('contextrestored', drawAll)

  return {
    /** Lets them fall until what it returns is called. */
    run() {
      if (isCalm) return undefined
      let last = performance.now()
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick)
        const seconds = Math.min((now - last) / 1000, LONGEST_TICK)
        last = now
        const floor = floorNow()
        for (const petal of fall.pass(Math.max(0, seconds), floor.inAir)) {
          floorPainter.lying(petal, floor)
        }
        drawAir()
      }
      let frame = requestAnimationFrame(tick)
      return () => cancelAnimationFrame(frame)
    },
    end() {
      resizer.disconnect()
      floorCanvas.removeEventListener('contextrestored', drawAll)
      floorCanvas.width = 0
      airCanvas.width = 0
    },
  }
}

/**
 * Petals fall around the cross, land softly and stay as they landed. For each
 * one that lands a new one comes from above. A reload sweeps the floor.
 */
export function Petals({ isFalling }: { isFalling: boolean }) {
  const floorRef = useRef<HTMLCanvasElement>(null)
  const airRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<ReturnType<typeof petalStage>>(null)

  useEffect(() => {
    if (!(floorRef.current && airRef.current)) return
    const stage = petalStage(floorRef.current, airRef.current)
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
