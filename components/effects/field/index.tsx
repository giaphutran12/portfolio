'use client'

import { useEffect, useRef } from 'react'
import s from './field.module.css'
import { LiveLayer } from './live-layer'
import { announce } from './signal'
import { drawStill } from './still-layer'

/** Waits for the first paint and a quiet moment before drawing anything. */
function whenQuiet(run: () => void) {
  let cancel = () => undefined as undefined
  const wait = () => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 1500 })
      cancel = () => void window.cancelIdleCallback(id)
    } else {
      const id = setTimeout(run, 200)
      cancel = () => void clearTimeout(id)
    }
  }
  if (document.readyState === 'complete') wait()
  else window.addEventListener('load', wait, { once: true })
  return () => {
    window.removeEventListener('load', wait)
    cancel()
  }
}

const isStill = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const canUseWorker = () =>
  typeof Worker !== 'undefined' &&
  'transferControlToOffscreen' in HTMLCanvasElement.prototype

function drawOn(layer: HTMLElement) {
  if (isStill() || !canUseWorker()) {
    announce(false)
    return drawStill(layer)
  }
  const live = new LiveLayer(layer)
  return () => live.end()
}

export function Field() {
  const layerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    let end: (() => void) | undefined
    const cancel = whenQuiet(() => {
      end = drawOn(layer)
    })
    return () => {
      cancel()
      end?.()
    }
  }, [])

  return <div ref={layerRef} className={s.layer} aria-hidden="true" />
}
