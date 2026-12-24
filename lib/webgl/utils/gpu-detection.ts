export type GPUCapability = {
  hasWebGPU: boolean
  hasWebGL2: boolean
  hasWebGL1: boolean
  hasGPU: boolean
  preferredRenderer: 'webgpu' | 'webgl2' | 'webgl1' | 'none'
  dpr: number
  isLowPower: boolean
}

const NO_GPU: GPUCapability = {
  hasWebGPU: false,
  hasWebGL2: false,
  hasWebGL1: false,
  hasGPU: false,
  preferredRenderer: 'none',
  dpr: 1,
  isLowPower: false,
}

let cachedCapability: GPUCapability | null = null

const opensContext = (...names: string[]) => {
  try {
    const canvas = document.createElement('canvas')
    return names.some((name) => canvas.getContext(name) !== null)
  } catch {
    return false
  }
}

function bestRenderer(
  hasWebGPU: boolean,
  hasWebGL2: boolean,
  hasWebGL1: boolean
): GPUCapability['preferredRenderer'] {
  if (hasWebGPU) return 'webgpu'
  if (hasWebGL2) return 'webgl2'
  return hasWebGL1 ? 'webgl1' : 'none'
}

function measureCapability(): GPUCapability {
  const hasWebGPU = isWebGPUAvailable()
  const hasWebGL2 = opensContext('webgl2')
  const hasWebGL1 = opensContext('webgl', 'experimental-webgl')
  const preferredRenderer = bestRenderer(hasWebGPU, hasWebGL2, hasWebGL1)

  return {
    hasWebGPU,
    hasWebGL2,
    hasWebGL1,
    hasGPU: preferredRenderer !== 'none',
    preferredRenderer,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    isLowPower: window.matchMedia('(any-pointer: coarse) and (hover: none)')
      .matches,
  }
}

export function detectGPUCapability(): GPUCapability {
  if (typeof window === 'undefined') return NO_GPU

  cachedCapability ??= measureCapability()
  return cachedCapability
}

export function isWebGPUAvailable(): boolean {
  if (typeof window === 'undefined') return false
  return 'gpu' in navigator
}

export function isGPUAvailable(): boolean {
  return detectGPUCapability().hasGPU
}

export async function initWebGPU(): Promise<{
  adapter: GPUAdapter
  device: GPUDevice
} | null> {
  if (!isWebGPUAvailable()) return null

  try {
    const adapter = await navigator.gpu.requestAdapter()
    if (adapter) return { adapter, device: await adapter.requestDevice() }

    console.warn('WebGPU: No adapter found, falling back to WebGL')
    return null
  } catch (error) {
    console.warn('WebGPU initialization failed, falling back to WebGL:', error)
    return null
  }
}
