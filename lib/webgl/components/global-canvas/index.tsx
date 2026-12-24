'use client'

import { Canvas } from '@react-three/fiber'
import cn from 'clsx'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { useWebGLStore } from '@/lib/webgl/store'
import {
  createRenderer,
  type RendererType,
} from '@/lib/webgl/utils/create-renderer'
import { detectGPUCapability } from '@/lib/webgl/utils/gpu-detection'
import { SCENE_CANVAS, Scene } from '../scene'
import s from './global-canvas.module.css'

const isDevelopment = process.env.NODE_ENV === 'development'

const RendererBadge = ({ type }: { type: RendererType }) => (
  <div
    style={{
      position: 'absolute',
      bottom: 8,
      right: 8,
      fontSize: 10,
      opacity: 0.5,
      pointerEvents: 'none',
      fontFamily: 'monospace',
    }}
  >
    {type === 'webgpu' ? '🚀 WebGPU' : '🎮 WebGL'}
  </div>
)

type GlobalCanvasProps = {
  render?: boolean
  postprocessing?: boolean
  alpha?: boolean
  className?: string
  forceWebGL?: boolean
}

export function GlobalCanvas({
  render = true,
  postprocessing = false,
  alpha = true,
  className,
  forceWebGL = false,
}: GlobalCanvasProps) {
  const { isActivated, isActive, getWebGLTunnel, getDOMTunnel } =
    useWebGLStore()
  const [rendererType, setRendererType] = useState<RendererType | null>(null)
  const { hasGPU, dpr } = detectGPUCapability()

  if (!isActivated) return null

  if (!hasGPU) {
    if (isDevelopment) {
      console.info('🎮 No GPU detected. WebGL/WebGPU canvas disabled.')
    }
    return null
  }

  const openRenderer = async (canvas: HTMLCanvasElement) => {
    const { renderer, type } = await createRenderer({
      canvas,
      alpha,
      antialias: !postprocessing && dpr < 2,
      powerPreference: 'high-performance',
      stencil: !postprocessing,
      depth: !postprocessing,
      forceWebGL,
    })
    setRendererType(type)
    return renderer
  }

  const WebGLTunnel = getWebGLTunnel()
  const DOMTunnel = getDOMTunnel()

  return (
    <div
      className={cn(s.globalCanvas, className)}
      style={{
        visibility: isActive ? 'visible' : 'hidden',
        pointerEvents: isActive ? 'auto' : 'none',
      }}
    >
      <Canvas
        {...SCENE_CANVAS}
        gl={({ canvas }) => openRenderer(canvas as HTMLCanvasElement)}
        dpr={[1, dpr]}
        {...(typeof document !== 'undefined' && {
          eventSource: document.documentElement,
        })}
        style={{ pointerEvents: isActive ? 'all' : 'none' }}
      >
        <Scene
          render={render && isActive}
          postprocessing={postprocessing}
          Content={WebGLTunnel.Out}
        />
      </Canvas>
      <DOMTunnel.Out />
      {isDevelopment && rendererType && <RendererBadge type={rendererType} />}
    </div>
  )
}

export const LazyGlobalCanvas = dynamic(
  () => Promise.resolve({ default: GlobalCanvas }),
  { ssr: false }
)
