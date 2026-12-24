'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { mutate } from '@/utils/raf'

export type ViewportValues = {
  vw: number
  dvh: number
  svh: number
  lvh: number
  scrollbarWidth: number
}

let viewportState: ViewportValues = {
  vw: 0,
  dvh: 0,
  svh: 0,
  lvh: 0,
  scrollbarWidth: 0,
}

const listeners = new Set<() => void>()

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

function getSnapshot(): ViewportValues {
  return viewportState
}

function getServerSnapshot(): ViewportValues {
  return {
    vw: 0,
    dvh: 0,
    svh: 0,
    lvh: 0,
    scrollbarWidth: 0,
  }
}

let cachedScrollbarWidth: number | null = null

function getScrollbarWidth(): number {
  if (cachedScrollbarWidth !== null) {
    return cachedScrollbarWidth
  }

  const outer = document.createElement('div')
  outer.style.visibility = 'hidden'
  outer.style.overflow = 'scroll'
  document.body.appendChild(outer)

  const inner = document.createElement('div')
  outer.appendChild(inner)

  const scrollbarWidth = outer.offsetWidth - inner.offsetWidth
  outer.remove()

  cachedScrollbarWidth = scrollbarWidth
  return scrollbarWidth
}

function updateViewport() {
  mutate(() => {
    const vw = document.documentElement.offsetWidth * 0.01
    const dvh = window.innerHeight * 0.01
    const svh = document.documentElement.clientHeight * 0.01
    const lvh = 1
    const scrollbarWidth = getScrollbarWidth()

    document.documentElement.style.setProperty(
      '--vw',
      `${Math.round(vw * 100) / 100}px`
    )
    document.documentElement.style.setProperty(
      '--dvh',
      `${Math.round(dvh * 100) / 100}px`
    )
    document.documentElement.style.setProperty(
      '--svh',
      `${Math.round(svh * 100) / 100}px`
    )
    document.documentElement.style.setProperty('--lvh', '1vh')
    document.documentElement.style.setProperty(
      '--scrollbar-width',
      `${Math.round(scrollbarWidth * 100) / 100}px`
    )

    const newState: ViewportValues = { vw, dvh, svh, lvh, scrollbarWidth }

    if (
      viewportState.vw !== vw ||
      viewportState.dvh !== dvh ||
      viewportState.svh !== svh ||
      viewportState.scrollbarWidth !== scrollbarWidth
    ) {
      viewportState = newState
      emitChange()
    }
  })
}

function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delay: number
): T {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  return ((...args: unknown[]) => {
    if (timeoutId) clearTimeout(timeoutId)
    timeoutId = setTimeout(() => fn(...args), delay)
  }) as T
}

const debouncedUpdateViewport = debounce(updateViewport, 100)

export function useViewport(): ViewportValues
export function useViewport<T>(selector: (state: ViewportValues) => T): T
export function useViewport<T>(
  selector?: (state: ViewportValues) => T
): ViewportValues | T {
  const selectorRef = useRef(selector)
  const resultRef = useRef<T | ViewportValues | undefined>(undefined)
  const stateRef = useRef<ViewportValues | undefined>(undefined)

  selectorRef.current = selector

  const getSnapshotWithSelector = (): T | ViewportValues => {
    const nextState = getSnapshot()

    if (!selectorRef.current) {
      return nextState
    }

    if (stateRef.current === nextState && resultRef.current !== undefined) {
      return resultRef.current
    }

    const nextResult = selectorRef.current(nextState)

    if (Object.is(resultRef.current, nextResult)) {
      return resultRef.current as T
    }

    stateRef.current = nextState
    resultRef.current = nextResult
    return nextResult
  }

  const getServerSnapshotWithSelector = (): T | ViewportValues => {
    const state = getServerSnapshot()
    return selectorRef.current ? selectorRef.current(state) : state
  }

  return useSyncExternalStore(
    subscribe,
    getSnapshotWithSelector,
    getServerSnapshotWithSelector
  )
}

export function useRealViewport(): ViewportValues {
  return useViewport()
}

export function RealViewport({ children }: { children?: React.ReactNode }) {
  useEffect(() => {
    updateViewport()

    window.addEventListener('resize', debouncedUpdateViewport, false)

    return () => {
      window.removeEventListener('resize', debouncedUpdateViewport, false)
    }
  }, [])

  return children ?? null
}
