'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

const isDevelopment = process.env.NODE_ENV === 'development'

const LazyGlobalCanvas = dynamic(
  () =>
    import('@/webgl/components/global-canvas').then((mod) => ({
      default: mod.LazyGlobalCanvas,
    })),
  { ssr: false }
)

const OrchestraTools = dynamic(
  () => import('@/dev').then((mod) => ({ default: mod.OrchestraTools })),
  { ssr: false }
)

const GSAPRuntime = dynamic(
  () =>
    import('@/components/effects/gsap').then((mod) => ({
      default: mod.GSAPRuntime,
    })),
  { ssr: false }
)

function useIsClient() {
  const [isClient, setIsClient] = useState(false)
  useEffect(() => setIsClient(true), [])
  return isClient
}

export function OptionalFeatures() {
  const isClient = useIsClient()
  return isClient && isDevelopment ? <OrchestraTools /> : null
}

export function AnimationRuntime() {
  if (!useIsClient()) return null

  return (
    <>
      <GSAPRuntime />
      <LazyGlobalCanvas forceWebGL />
    </>
  )
}
