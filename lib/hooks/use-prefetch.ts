import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

export function usePrefetch<T extends HTMLElement = HTMLElement>(
  href: Route | null | undefined,
  options?: IntersectionObserverInit
) {
  const ref = useRef<T>(null)
  const router = useRouter()
  const prefetchedRef = useRef(false)

  useEffect(() => {
    if (!href || prefetchedRef.current) return

    const element = ref.current
    if (!element) return

    prefetchedRef.current = false

    const handleIntersection = (entries: IntersectionObserverEntry[]) => {
      const [entry] = entries
      if (entry?.isIntersecting && !prefetchedRef.current) {
        const connection = (
          navigator as Navigator & {
            connection?: NetworkInformation
          }
        ).connection

        const shouldPrefetch =
          !connection ||
          (connection.effectiveType !== 'slow-2g' &&
            connection.effectiveType !== '2g' &&
            !connection.saveData)

        if (shouldPrefetch) {
          router.prefetch(href)
          prefetchedRef.current = true
        }
      }
    }

    const observer = new IntersectionObserver(handleIntersection, {
      rootMargin: '50px',
      ...options,
    })

    observer.observe(element)

    return () => {
      observer.disconnect()
    }
  }, [href, options, router])

  return href ? ref : { current: null }
}

interface NetworkInformation {
  readonly effectiveType: 'slow-2g' | '2g' | '3g' | '4g'
  readonly saveData: boolean
  readonly rtt?: number
  readonly downlink?: number
}
