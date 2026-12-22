'use client'

import { useEffect, useRef } from 'react'
import { type FieldSize, GoldField } from './field'
import s from './gold-lines.module.css'
import type { LinesMessage } from './worker'

const LIVELY_SECTIONS = ['hero', 'contact'] as const
const CALM_OPACITY = 0.2
const MAX_PIXEL_RATIO = 1.5

function livelyShare() {
  let share = 0
  for (const id of LIVELY_SECTIONS) {
    const rect = document.getElementById(id)?.getBoundingClientRect()
    if (!rect) continue
    const visible =
      Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
    share = Math.max(share, visible / Math.min(rect.height, window.innerHeight))
  }
  return Math.min(1, share)
}

interface Lines {
  resize: (size: FieldSize) => void
  point: (x: number, y: number) => void
  flow: (isFlowing: boolean) => void
  end: () => void
}

function drawStill(canvas: HTMLCanvasElement): Lines | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  const field = new GoldField(context)
  const ignore = () => undefined
  return {
    resize: (size) => field.resize(size),
    point: ignore,
    flow: ignore,
    end: ignore,
  }
}

function drawInWorker(canvas: HTMLCanvasElement): Lines {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (message: LinesMessage, transfer: Transferable[] = []) =>
    worker.postMessage(message, transfer)

  const offscreen = canvas.transferControlToOffscreen()
  send({ type: 'start', canvas: offscreen }, [offscreen])
  return {
    resize: (size) => send({ type: 'resize', size }),
    point: (x, y) => send({ type: 'point', x, y }),
    flow: (isFlowing) => send({ type: 'flow', isFlowing }),
    end: () => worker.terminate(),
  }
}

function startLines(canvas: HTMLCanvasElement): Lines | null {
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const canUseWorker =
    'transferControlToOffscreen' in canvas && typeof Worker !== 'undefined'
  return isStill || !canUseWorker ? drawStill(canvas) : drawInWorker(canvas)
}

export function GoldLines() {
  const layerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return

    const canvas = document.createElement('canvas')
    canvas.className = s.canvas ?? ''
    layer.append(canvas)

    const lines = startLines(canvas)
    if (!lines) {
      console.warn(
        '[gold-lines] no 2D canvas here, leaving the background flat'
      )
      canvas.remove()
      return
    }

    const resize = () =>
      lines.resize({
        width: layer.clientWidth,
        height: layer.clientHeight,
        ratio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
      })

    const settle = () => {
      const share = livelyShare()
      layer.style.opacity = String(
        CALM_OPACITY + (1 - CALM_OPACITY) * share ** 2
      )
      lines.flow(share > 0.05 && !document.hidden)
    }

    const follow = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') {
        lines.point(event.clientX, event.clientY)
      }
    }

    settle()
    const observer = new ResizeObserver(resize)
    observer.observe(layer)
    window.addEventListener('scroll', settle, { passive: true })
    window.addEventListener('pointermove', follow, { passive: true })
    document.addEventListener('visibilitychange', settle)

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', settle)
      window.removeEventListener('pointermove', follow)
      document.removeEventListener('visibilitychange', settle)
      lines.end()
      canvas.remove()
    }
  }, [])

  return <div ref={layerRef} className={s.layer} aria-hidden="true" />
}
