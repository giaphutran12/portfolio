'use client'

import { useEffect, useRef } from 'react'
import s from './gold-lines.module.css'
import { Noise } from './noise'

const LINE_GAP = 10
const POINT_GAP = 32
const OVERSCAN = 100
const WAVE_X = 64
const WAVE_Y = 40
const STROKE = 'rgba(200, 169, 126, 0.2)'
const MAX_PIXEL_RATIO = 1.5
const CALM_OPACITY = 0.2
const CURSOR_RADIUS = 220
const CURSOR_PUSH = 46

interface GoldLinesProps {
  lively?: readonly string[]
}

function visibleShare(ids: readonly string[]) {
  let share = 0
  for (const id of ids) {
    const rect = document.getElementById(id)?.getBoundingClientRect()
    if (!rect) continue
    const visible =
      Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
    share = Math.max(share, visible / Math.min(rect.height, window.innerHeight))
  }
  return Math.min(1, Math.max(0, share))
}

export function GoldLines({ lively = ['hero', 'contact'] }: GoldLinesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!(canvas && context)) return

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const noise = new Noise(Math.random())
    const cursor = { x: -9999, y: -9999, easedX: -9999, easedY: -9999 }
    let width = 0
    let height = 0
    let frame = 0
    let time = 0
    let last = 0

    function draw() {
      if (!context) return
      context.clearRect(0, 0, width, height)
      context.strokeStyle = STROKE
      context.lineWidth = 1

      const lines = Math.ceil((width + OVERSCAN * 2) / LINE_GAP)
      const points = Math.ceil((height + OVERSCAN * 2) / POINT_GAP)

      for (let i = 0; i <= lines; i++) {
        const baseX = i * LINE_GAP - OVERSCAN
        let previousX = 0
        let previousY = 0
        context.beginPath()

        for (let j = 0; j <= points; j++) {
          const baseY = j * POINT_GAP - OVERSCAN
          const angle =
            noise.perlin2(
              (baseX + time * 0.0125) * 0.002,
              (baseY + time * 0.005) * 0.0015
            ) * 20
          let x = baseX + Math.cos(angle) * WAVE_X
          let y = baseY + Math.sin(angle) * WAVE_Y

          const dx = x - cursor.easedX
          const dy = y - cursor.easedY
          const distance = Math.hypot(dx, dy)
          if (distance < CURSOR_RADIUS && distance > 0) {
            const push = (1 - distance / CURSOR_RADIUS) ** 2 * CURSOR_PUSH
            x += (dx / distance) * push
            y += (dy / distance) * push
          }

          if (j === 0) {
            context.moveTo(x, y)
          } else {
            context.quadraticCurveTo(
              previousX,
              previousY,
              (previousX + x) / 2,
              (previousY + y) / 2
            )
          }
          previousX = x
          previousY = y
        }
        context.stroke()
      }
    }

    function resize() {
      if (!(canvas && context)) return
      const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw()
    }

    function tick(now: number) {
      time += Math.min(now - last, 50)
      last = now
      cursor.easedX += (cursor.x - cursor.easedX) * 0.08
      cursor.easedY += (cursor.y - cursor.easedY) * 0.08
      draw()
      frame = requestAnimationFrame(tick)
    }

    function start() {
      if (frame || still || document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }

    function stop() {
      cancelAnimationFrame(frame)
      frame = 0
    }

    function settle() {
      if (!canvas) return
      const share = visibleShare(lively)
      canvas.style.opacity = String(
        CALM_OPACITY + (1 - CALM_OPACITY) * share ** 2
      )
      if (share > 0.05) start()
      else stop()
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      if (cursor.x === -9999) {
        cursor.easedX = event.clientX
        cursor.easedY = event.clientY
      }
      cursor.x = event.clientX
      cursor.y = event.clientY
    }

    function onVisibility() {
      if (document.hidden) stop()
      else settle()
    }

    resize()
    settle()
    window.addEventListener('scroll', settle, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    return () => {
      stop()
      observer.disconnect()
      window.removeEventListener('scroll', settle)
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [lively])

  return <canvas ref={canvasRef} className={s.canvas} />
}
