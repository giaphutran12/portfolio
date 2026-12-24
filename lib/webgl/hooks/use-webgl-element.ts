'use client'

import { type Rect, useRect } from 'hamo'
import { useEffect, useRef, useState } from 'react'

type UseWebGLElementOptions = {
  rootMargin?: string
  threshold?: number | number[]
  initialVisible?: boolean
}

type UseWebGLElementReturn<T extends HTMLElement = HTMLElement> = {
  setRef: (element: T | null) => void
  rect: Rect
  isVisible: boolean
}

export function useWebGLElement<T extends HTMLElement = HTMLElement>({
  rootMargin = '200px',
  threshold,
  initialVisible = true,
}: UseWebGLElementOptions = {}): UseWebGLElementReturn<T> {
  const [isVisible, setIsVisible] = useState(initialVisible)
  const [setRectRef, rect] = useRect()
  const elementRef = useRef<T | null>(null)
  const observerRef = useRef<IntersectionObserver | null>(null)

  const watch = (element: T) => {
    observerRef.current = new IntersectionObserver(
      ([entry]) => {
        if (entry) setIsVisible(entry.isIntersecting)
      },
      { rootMargin, threshold: threshold ?? 0 }
    )
    observerRef.current.observe(element)
  }

  const setRef = (element: T | null) => {
    setRectRef(element)
    observerRef.current?.disconnect()
    observerRef.current = null
    elementRef.current = element
    if (element) watch(element)
  }

  useEffect(() => () => observerRef.current?.disconnect(), [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: watch only reads the options listed here
  useEffect(() => {
    if (!elementRef.current) return

    observerRef.current?.disconnect()
    watch(elementRef.current)
    return () => observerRef.current?.disconnect()
  }, [rootMargin, threshold])

  return { setRef, rect, isVisible }
}
