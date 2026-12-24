'use client'

import { type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react'
import { mutate } from '@/utils/raf'

export type ViewportValues = {
  vw: number
  dvh: number
  svh: number
  lvh: number
  scrollbarWidth: number
}

const RESIZE_REST_MS = 100
const NOT_MEASURED: ViewportValues = {
  vw: 0,
  dvh: 0,
  svh: 0,
  lvh: 0,
  scrollbarWidth: 0,
}
const MEASURED = [
  ['vw', '--vw'],
  ['dvh', '--dvh'],
  ['svh', '--svh'],
  ['scrollbarWidth', '--scrollbar-width'],
] as const

let viewport = NOT_MEASURED
const listeners = new Set<() => void>()

function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

function measureScrollbar(): number {
  const outer = document.createElement('div')
  const inner = document.createElement('div')
  outer.style.visibility = 'hidden'
  outer.style.overflow = 'scroll'
  document.body.appendChild(outer)
  outer.appendChild(inner)
  const width = outer.offsetWidth - inner.offsetWidth
  outer.remove()
  return width
}

let scrollbarWidth: number | undefined

function measureViewport(): ViewportValues {
  const { offsetWidth, clientHeight } = document.documentElement
  scrollbarWidth ??= measureScrollbar()
  return {
    vw: offsetWidth * 0.01,
    dvh: window.innerHeight * 0.01,
    svh: clientHeight * 0.01,
    lvh: 1,
    scrollbarWidth,
  }
}

function writeViewport(next: ViewportValues) {
  const { style } = document.documentElement
  for (const [name, property] of MEASURED) {
    style.setProperty(property, `${Math.round(next[name] * 100) / 100}px`)
  }
  style.setProperty('--lvh', '1vh')
}

function updateViewport() {
  mutate(() => {
    const next = measureViewport()
    writeViewport(next)
    if (MEASURED.every(([name]) => viewport[name] === next[name])) return
    viewport = next
    for (const listener of listeners) listener()
  })
}

let resizeRest: ReturnType<typeof setTimeout> | undefined

function updateAfterResize() {
  clearTimeout(resizeRest)
  resizeRest = setTimeout(updateViewport, RESIZE_REST_MS)
}

export function useViewport(): ViewportValues
export function useViewport<T>(selector: (state: ViewportValues) => T): T
export function useViewport<T>(
  selector?: (state: ViewportValues) => T
): ViewportValues | T {
  const lastRef = useRef<{ state: ViewportValues; result: ViewportValues | T }>(
    null
  )
  const select = (state: ViewportValues) => (selector ? selector(state) : state)

  const readSelected = () => {
    if (lastRef.current?.state !== viewport) {
      lastRef.current = { state: viewport, result: select(viewport) }
    }
    return lastRef.current.result
  }

  return useSyncExternalStore(subscribe, readSelected, () =>
    select(NOT_MEASURED)
  )
}

export function useRealViewport(): ViewportValues {
  return useViewport()
}

export function RealViewport({ children }: { children?: ReactNode }) {
  useEffect(() => {
    updateViewport()
    window.addEventListener('resize', updateAfterResize, false)
    return () => window.removeEventListener('resize', updateAfterResize, false)
  }, [])

  return children ?? null
}
