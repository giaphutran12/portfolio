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
  {
    ssr: false,
  }
)

type CanvasContextValue = {
  WebGLTunnel?: ReturnType<typeof tunnel>
  DOMTunnel?: ReturnType<typeof tunnel>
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

  const [localWebGLTunnel] = useState(() => (local ? tunnel() : null))
  const [localDOMTunnel] = useState(() => (local ? tunnel() : null))

  const globalWebGLTunnel = !local && shouldRender ? getWebGLTunnel() : null
  const globalDOMTunnel = !local && shouldRender ? getDOMTunnel() : null

  useLayoutEffect(() => {
    if (!local && shouldRender) {
      activate()
      setActive(true)
      return () => setActive(false)
    }
    return undefined
  }, [local, shouldRender, activate, setActive])

  const WebGLTunnel = local ? localWebGLTunnel : globalWebGLTunnel
  const DOMTunnel = local ? localDOMTunnel : globalDOMTunnel

  const tunnelsReady = local
    ? localWebGLTunnel && localDOMTunnel
    : globalWebGLTunnel && globalDOMTunnel

  const contextValue: CanvasContextValue =
    shouldRender && tunnelsReady && WebGLTunnel && DOMTunnel
      ? { WebGLTunnel, DOMTunnel }
      : {}

  return (
    <CanvasContext.Provider value={contextValue}>
      {local && shouldRender && localWebGLTunnel && localDOMTunnel && (
        <WebGLCanvas {...props} />
      )}
      {children}
    </CanvasContext.Provider>
  )
}

export function useCanvas() {
  return useContext(CanvasContext) as Required<CanvasContextValue>
}
