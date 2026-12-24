import { useFrame, useThree } from '@react-three/fiber'
import { useObjectFit, useWindowSize } from 'hamo'
import { useEffect, useRef, useState } from 'react'
import { CanvasTexture, LinearFilter, type Mesh } from 'three'
import { useFlowmap } from '@/webgl/components/flowmap-provider'
import { useWebGLRect } from '@/webgl/hooks/use-webgl-rect'
import { AnimatedGradientMaterial } from './material'

const RED_TO_BLACK = ['#ff0000', '#000000']

function makeTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas)
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  return texture
}

function paintGradient(canvas: HTMLCanvasElement, colors: string[]) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
  if (colors.length > 1) {
    for (const [index, color] of colors.entries()) {
      gradient.addColorStop(index / (colors.length - 1), color)
    }
  }
  ctx.fillStyle = colors.length > 1 ? gradient : (colors[0] ?? '#000000')
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return true
}

function useGradient(colors: string[]) {
  const [canvas] = useState(() => document.createElement('canvas'))
  const [texture] = useState(() => makeTexture(canvas))

  useEffect(() => () => texture.dispose(), [texture])

  useEffect(() => {
    if (paintGradient(canvas, colors)) texture.needsUpdate = true
  }, [colors, texture, canvas])

  return texture
}

interface Look {
  amplitude?: number
  frequency?: number
  colorAmplitude?: number
  colorFrequency?: number
  quantize?: number
  radial?: boolean
  flowmap?: boolean
  colors?: string[]
}

function useMaterial(
  rect: DOMRect,
  {
    amplitude = 2,
    frequency = 0.33,
    colorAmplitude = 2,
    colorFrequency = 0.33,
    quantize = 0,
    radial = false,
    flowmap: hasFlowmap = true,
    colors = RED_TO_BLACK,
  }: Look
) {
  const flowmap = useFlowmap('fluid')
  const [material] = useState(
    () =>
      new AnimatedGradientMaterial({
        amplitude,
        frequency,
        colorAmplitude,
        colorFrequency,
        quantize,
        radial,
        ...(hasFlowmap && { flowmap }),
      })
  )
  const colorsTexture = useGradient(colors)
  const [aspectX = 1, aspectY = 1] = useObjectFit(
    rect.width,
    rect.height,
    1,
    1,
    'contain'
  )
  const { width: windowWidth = 0, height: windowHeight = 0 } = useWindowSize()
  const dpr = useThree((state) => state.viewport.dpr)

  useEffect(() => () => material.dispose(), [material])

  useEffect(() => {
    Object.assign(material, { amplitude, frequency, quantize, dpr })
    Object.assign(material, { colorAmplitude, colorFrequency, colorsTexture })
  }, [
    material,
    amplitude,
    frequency,
    quantize,
    dpr,
    colorAmplitude,
    colorFrequency,
    colorsTexture,
  ])

  useEffect(() => {
    material.aspect.set(aspectX, aspectY)
    material.resolution.set(windowWidth, windowHeight)
  }, [material, aspectX, aspectY, windowWidth, windowHeight])

  return material
}

interface WebGLAnimatedGradientProps extends Look {
  rect: DOMRect
  visible?: boolean
  speed?: number
}

export function WebGLAnimatedGradient({
  rect,
  visible = true,
  speed = 1,
  ...look
}: WebGLAnimatedGradientProps) {
  const material = useMaterial(rect, look)
  const meshRef = useRef<Mesh>(null!)

  useWebGLRect(
    rect,
    ({ scale, position, rotation }) => {
      const mesh = meshRef.current
      mesh.position.set(position.x, position.y, position.z)
      mesh.rotation.set(rotation.x, rotation.y, rotation.z)
      mesh.scale.set(scale.x, scale.y, scale.z)
      mesh.updateMatrix()
    },
    { visible }
  )

  useFrame(({ clock }) => {
    if (!visible) return
    material.time = clock.getElapsedTime() * speed * 0.05
  })

  return (
    <mesh matrixAutoUpdate={false} ref={meshRef}>
      <planeGeometry />
      <primitive object={material} />
    </mesh>
  )
}
