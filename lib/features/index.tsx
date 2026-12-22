'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

const isDevelopment = process.env.NODE_ENV === 'development'

// Lazy imports to avoid loading unused features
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

/** Development tools, mounted once in the root layout. */
export function OptionalFeatures() {
  const isClient = useIsClient()
  return isClient && isDevelopment ? <OrchestraTools /> : null
}

/**
 * GSAP ticker and the shared WebGL canvas. Mounted by `<Wrapper>` only, so
 * pages that do not use it never download GSAP or three.js.
 */
export function AnimationRuntime() {
  if (!useIsClient()) return null

  return (
    <>
      <GSAPRuntime />
      {/* WebGL/WebGPU Canvas - lazy loaded, only mounts when <Wrapper webgl> is used */}
      <LazyGlobalCanvas forceWebGL />
    </>
  )
}
