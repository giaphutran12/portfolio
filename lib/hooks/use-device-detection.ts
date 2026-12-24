import { useMediaQuery } from 'hamo'
import { useEffect, useState } from 'react'
import { breakpoints } from '@/styles/config'
import {
  detectGPUCapability,
  type GPUCapability,
} from '@/webgl/utils/gpu-detection'
import { usePreferredReducedMotion } from './use-sync-external'

export function useDeviceDetection() {
  const breakpoint = breakpoints.dt

  const isMobile = useMediaQuery(`(max-width: ${breakpoint - 1}px)`)
  const isDesktop = useMediaQuery(`(min-width: ${breakpoint}px)`)
  const isReducedMotion = usePreferredReducedMotion()

  const [gpuCapability, setGpuCapability] = useState<GPUCapability>(() => ({
    hasWebGPU: false,
    hasWebGL2: false,
    hasWebGL1: false,
    hasGPU: false,
    preferredRenderer: 'none',
    dpr: 1,
    isLowPower: false,
  }))

  const [isSafari, setIsSafari] = useState<boolean | undefined>(undefined)

  const isLowPowerMode = useMediaQuery(
    '(any-pointer: coarse) and (hover: none)'
  )

  useEffect(() => {
    const capability = detectGPUCapability()
    setGpuCapability(capability)

    setIsSafari(/^((?!chrome|android).)*safari/i.test(navigator.userAgent))
  }, [])

  const hasGPU = gpuCapability.hasGPU && !isLowPowerMode

  return {
    isMobile,
    isDesktop,

    isReducedMotion,

    hasGPU,
    hasWebGPU: gpuCapability.hasWebGPU,
    hasWebGL: gpuCapability.hasWebGL2 || gpuCapability.hasWebGL1,
    gpuCapability,

    isWebGL: hasGPU,

    isLowPowerMode,
    dpr: gpuCapability.dpr,

    isSafari,
  }
}
