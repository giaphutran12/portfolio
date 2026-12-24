import { useMediaQuery } from 'hamo'
import { useEffect, useState } from 'react'
import { breakpoints } from '@/styles/config'
import {
  detectGPUCapability,
  type GPUCapability,
} from '@/webgl/utils/gpu-detection'
import { usePreferredReducedMotion } from './use-sync-external'

const SAFARI = /^((?!chrome|android).)*safari/i

const UNKNOWN_GPU: GPUCapability = {
  hasWebGPU: false,
  hasWebGL2: false,
  hasWebGL1: false,
  hasGPU: false,
  preferredRenderer: 'none',
  dpr: 1,
  isLowPower: false,
}

function useBrowser() {
  const [gpuCapability, setGpuCapability] = useState(UNKNOWN_GPU)
  const [isSafari, setIsSafari] = useState<boolean>()

  useEffect(() => {
    setGpuCapability(detectGPUCapability())
    setIsSafari(SAFARI.test(navigator.userAgent))
  }, [])

  return { gpuCapability, isSafari }
}

export function useDeviceDetection() {
  const isMobile = useMediaQuery(`(max-width: ${breakpoints.dt - 1}px)`)
  const isDesktop = useMediaQuery(`(min-width: ${breakpoints.dt}px)`)
  const isReducedMotion = usePreferredReducedMotion()
  const { gpuCapability, isSafari } = useBrowser()
  const isLowPowerMode = useMediaQuery(
    '(any-pointer: coarse) and (hover: none)'
  )
  const { hasWebGPU, hasWebGL2, hasWebGL1, dpr } = gpuCapability
  const hasGPU = gpuCapability.hasGPU && !isLowPowerMode

  return {
    isMobile,
    isDesktop,
    isReducedMotion,
    hasGPU,
    hasWebGPU,
    hasWebGL: hasWebGL2 || hasWebGL1,
    gpuCapability,
    isWebGL: hasGPU,
    isLowPowerMode,
    dpr,
    isSafari,
  }
}
