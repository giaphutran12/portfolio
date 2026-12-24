'use client'

import { Canvas } from '@react-three/fiber'
import cn from 'clsx'
import { useContext } from 'react'
import { SCENE_CANVAS, Scene } from '@/webgl/components/scene'
import { CanvasContext } from './'
import s from './webgl.module.css'

type WebGLCanvasProps = React.HTMLAttributes<HTMLDivElement> & {
  render?: boolean
  postprocessing?: boolean
  alpha?: boolean
  className?: string
}

export function WebGLCanvas({
  render = true,
  postprocessing = false,
  alpha = true,
  className,
  ...props
}: WebGLCanvasProps) {
  const { WebGLTunnel, DOMTunnel } = useContext(CanvasContext)

  if (!(WebGLTunnel && DOMTunnel)) return null

  return (
    <div className={cn(s.webgl, className)} {...props}>
      <Canvas
        {...SCENE_CANVAS}
        gl={{
          precision: 'highp',
          powerPreference: 'high-performance',
          antialias: !postprocessing && window.devicePixelRatio < 2,
          alpha,
          ...(postprocessing && { stencil: false, depth: false }),
        }}
        dpr={[1, 2]}
        eventSource={document.documentElement}
        style={{ pointerEvents: 'all' }}
      >
        <Scene
          render={render}
          postprocessing={postprocessing}
          Content={WebGLTunnel.Out}
        />
      </Canvas>
      <DOMTunnel.Out />
    </div>
  )
}
