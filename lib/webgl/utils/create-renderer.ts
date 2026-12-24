import type { WebGLRenderer } from 'three'
import { detectGPUCapability, isWebGPUAvailable } from './gpu-detection'

export type RendererType = 'webgpu' | 'webgl'

export type CreateRendererOptions = {
  canvas: HTMLCanvasElement
  alpha?: boolean
  antialias?: boolean
  powerPreference?: 'high-performance' | 'low-power'
  precision?: 'highp' | 'mediump' | 'lowp'
  stencil?: boolean
  depth?: boolean
  forceWebGL?: boolean
}

export type RendererResult = {
  renderer: WebGLRenderer
  type: RendererType
  isWebGPU: boolean
}

const needsSmoothing = (isAsked: boolean) =>
  isAsked && detectGPUCapability().dpr < 2

const canUseWebGPU = ({ forceWebGL = false }: CreateRendererOptions) =>
  !forceWebGL && isWebGPUAvailable() && !detectGPUCapability().isLowPower

async function createWebGPURenderer({
  canvas,
  alpha = true,
  antialias = true,
  powerPreference = 'high-performance',
}: CreateRendererOptions): Promise<RendererResult> {
  const { WebGPURenderer } = await import('three/webgpu')
  const renderer = new WebGPURenderer({
    canvas,
    alpha,
    antialias: needsSmoothing(antialias),
    powerPreference,
    forceWebGL: false,
  })
  await renderer.init()

  return {
    renderer: renderer as unknown as WebGLRenderer,
    type: 'webgpu',
    isWebGPU: true,
  }
}

export async function createWebGLRenderer({
  canvas,
  alpha = true,
  antialias = true,
  powerPreference = 'high-performance',
  precision = 'highp',
  stencil = false,
  depth = true,
}: CreateRendererOptions): Promise<RendererResult> {
  const { WebGLRenderer } = await import('three')
  const renderer = new WebGLRenderer({
    canvas,
    alpha,
    antialias: needsSmoothing(antialias),
    powerPreference,
    precision,
    stencil,
    depth,
  })

  return { renderer, type: 'webgl', isWebGPU: false }
}

export async function createRenderer(
  options: CreateRendererOptions
): Promise<RendererResult> {
  if (canUseWebGPU(options)) {
    try {
      const result = await createWebGPURenderer(options)
      console.info('🚀 Using WebGPU renderer')
      return result
    } catch (error) {
      console.warn('WebGPU renderer failed, falling back to WebGL:', error)
    }
  }

  const result = await createWebGLRenderer(options)
  console.info('🎮 Using WebGL renderer')
  return result
}
