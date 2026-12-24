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

  const setRef = (element: T | null) => {
    setRectRef(element)

    if (observerRef.current) {
      observerRef.current.disconnect()
      observerRef.current = null
    }

    elementRef.current = element

    if (element) {
      observerRef.current = new IntersectionObserver(
        ([entry]) => {
          if (entry) setIsVisible(entry.isIntersecting)
        },
        { rootMargin, threshold: threshold ?? 0 }
      )
      observerRef.current.observe(element)
    }
  }

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect()
    }
  }, [])

  useEffect(() => {
    const element = elementRef.current
    if (!element) return

    observerRef.current?.disconnect()
    observerRef.current = new IntersectionObserver(
      ([entry]) => {
        if (entry) setIsVisible(entry.isIntersecting)
      },
      { rootMargin, threshold: threshold ?? 0 }
    )
    observerRef.current.observe(element)

    return () => {
      observerRef.current?.disconnect()
    }
  }, [rootMargin, threshold])

  return {
    setRef,
    rect,
    isVisible,
  }
}
