'use client'

import { useEffect, useRef } from 'react'
import s from './field.module.css'
import { type Layer, StillLayer } from './layer'
import { LiveLayer } from './live-layer'
import { announce } from './signal'

/** Waits for the first paint and a quiet moment before drawing anything. */
function whenQuiet(run: () => void) {
  const gone = new AbortController()
  const runUnlessGone = () => {
    if (!gone.signal.aborted) run()
  }
  const wait = () => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(runUnlessGone, { timeout: 1500 })
    } else setTimeout(runUnlessGone, 200)
  }
  if (document.readyState === 'complete') wait()
  else
    window.addEventListener('load', wait, { once: true, signal: gone.signal })
  return () => gone.abort()
}

const isStill = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const canUseWorker = () =>
  typeof Worker !== 'undefined' &&
  'transferControlToOffscreen' in HTMLCanvasElement.prototype

export function Field() {
  const layerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    let drawing: Layer | undefined
    const cancel = whenQuiet(() => {
      const isLive = !isStill() && canUseWorker()
      if (!isLive) announce(false)
      drawing = isLive ? new LiveLayer(layer) : new StillLayer(layer)
    })
    return () => {
      cancel()
      drawing?.end()
    }
  }, [])

  return <div ref={layerRef} className={s.layer} aria-hidden="true" />
}
