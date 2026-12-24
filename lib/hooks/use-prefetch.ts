import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

const SLOW_NETWORKS: readonly string[] = ['slow-2g', '2g']

interface NetworkInformation {
  readonly effectiveType: 'slow-2g' | '2g' | '3g' | '4g'
  readonly saveData: boolean
  readonly rtt?: number
  readonly downlink?: number
}

export const networkNow = () =>
  (navigator as Navigator & { connection?: NetworkInformation }).connection

export const savesData = () => networkNow()?.saveData === true

function canPrefetch(): boolean {
  const network = networkNow()
  if (!network) return true
  return !(network.saveData || SLOW_NETWORKS.includes(network.effectiveType))
}

export function usePrefetch<T extends HTMLElement = HTMLElement>(
  href: Route | null | undefined,
  options?: IntersectionObserverInit
) {
  const ref = useRef<T>(null)
  const router = useRouter()
  const isPrefetchedRef = useRef(false)

  useEffect(() => {
    const element = ref.current
    if (!(href && element) || isPrefetchedRef.current) return

    const prefetchInView = ([entry]: IntersectionObserverEntry[]) => {
      if (!entry?.isIntersecting || isPrefetchedRef.current) return
      if (!canPrefetch()) return
      router.prefetch(href)
      isPrefetchedRef.current = true
    }

    const observer = new IntersectionObserver(prefetchInView, {
      rootMargin: '50px',
      ...options,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [href, options, router])

  return href ? ref : { current: null }
}
