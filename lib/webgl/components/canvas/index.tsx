'use client'

import dynamic from 'next/dynamic'
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useLayoutEffect,
  useState,
} from 'react'
import tunnel from 'tunnel-rat'
import { useDeviceDetection } from '@/lib/hooks/use-device-detection'
import { useWebGLStore } from '@/lib/webgl/store'

const WebGLCanvas = dynamic(
  () => import('./webgl').then(({ WebGLCanvas }) => WebGLCanvas),
  { ssr: false }
)

type Tunnel = ReturnType<typeof tunnel>

type CanvasContextValue = {
  WebGLTunnel?: Tunnel
  DOMTunnel?: Tunnel
}

type CanvasProps = PropsWithChildren<{
  root?: boolean
  force?: boolean
  local?: boolean
}>

export const CanvasContext = createContext<CanvasContextValue>({})

export function Canvas({
  children,
  root = false,
  force = false,
  local = false,
  ...props
}: CanvasProps) {
  const { isWebGL } = useDeviceDetection()
  const shouldRender = root && (isWebGL || force)

  const { activate, setActive, getWebGLTunnel, getDOMTunnel } = useWebGLStore()

  const [localTunnels] = useState(() =>
    local ? { WebGLTunnel: tunnel(), DOMTunnel: tunnel() } : null
  )

  const isGlobal = shouldRender && !local
  const isLocal = shouldRender && local && localTunnels !== null

  useLayoutEffect(() => {
    if (!isGlobal) return undefined

    activate()
    setActive(true)
    return () => setActive(false)
  }, [isGlobal, activate, setActive])

  const pickTunnels = (): CanvasContextValue => {
    if (!isGlobal) return (shouldRender && localTunnels) || {}
    return { WebGLTunnel: getWebGLTunnel(), DOMTunnel: getDOMTunnel() }
  }

  return (
    <CanvasContext.Provider value={pickTunnels()}>
      {isLocal && <WebGLCanvas {...props} />}
      {children}
    </CanvasContext.Provider>
  )
}

export function useCanvas() {
  return useContext(CanvasContext) as Required<CanvasContextValue>
}
