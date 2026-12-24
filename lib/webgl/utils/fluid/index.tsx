import { useFrame, useThree } from '@react-three/fiber'
import { types } from '@theatre/core'
import { useEffect, useRef } from 'react'
import { useCurrentSheet } from '@/dev/theatre'
import { useTheatre } from '@/dev/theatre/hooks/use-theatre'
import { Fluid } from '@/webgl/utils/fluid/fluid-sim'

export function useFluidSim() {
  const sheet = useCurrentSheet()
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)

  const fluidRef = useRef<Fluid | null>(null)
  if (!fluidRef.current) {
    fluidRef.current = new Fluid(gl, {
      size: 256,
      dyeRes: 1024,
      velocityDissipation: 0.995,
      densityDissipation: 0.99,
      curlStrength: 35,
      radius: 0.8,
    })
  }
  const fluid = fluidRef.current

  useEffect(() => {
    return () => {
      fluidRef.current?.destroy()
    }
  }, [])

  const lastMouseRef = useRef({ x: 0, y: 0, isInit: false })

  useEffect(() => {
    const updateMouse = (event: MouseEvent | TouchEvent) => {
      let clientX: number
      let clientY: number

      if ('changedTouches' in event && event.changedTouches?.length) {
        clientX = event.changedTouches[0]?.clientX ?? 0
        clientY = event.changedTouches[0]?.clientY ?? 0
      } else if ('clientX' in event) {
        clientX = event.clientX
        clientY = event.clientY
      } else {
        return
      }

      const lastMouse = lastMouseRef.current

      if (!lastMouse.isInit) {
        lastMouse.isInit = true
        lastMouse.x = clientX
        lastMouse.y = clientY
        return
      }

      const deltaX = clientX - lastMouse.x
      const deltaY = clientY - lastMouse.y

      lastMouse.x = clientX
      lastMouse.y = clientY

      if (Math.abs(deltaX) || Math.abs(deltaY)) {
        const normalizedX = clientX / size.width
        const normalizedY = 1 - clientY / size.height

        fluid.addSplat(normalizedX, normalizedY, deltaX * 8, deltaY * -8)
      }
    }

    const handleMouseMove = (event: MouseEvent) => updateMouse(event)
    const handleTouchMove = (event: TouchEvent) => updateMouse(event)

    window.addEventListener('mousemove', handleMouseMove, false)
    window.addEventListener('touchmove', handleTouchMove, false)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove, false)
      window.removeEventListener('touchmove', handleTouchMove, false)
    }
  }, [fluid, size.width, size.height])

  useEffect(() => {
    fluid.splatMaterial.uniforms.uAspect!.value = size.width / size.height
  }, [size, fluid])

  useTheatre(
    sheet,
    'fluid simulation',
    {
      density: types.number(0.99, { range: [0, 1], nudgeMultiplier: 0.01 }),
      velocity: types.number(0.995, { range: [0, 1], nudgeMultiplier: 0.01 }),
      pressure: types.number(0.8, { range: [0, 1], nudgeMultiplier: 0.01 }),
      curl: types.number(32, { range: [0, 100], nudgeMultiplier: 1 }),
      radius: types.number(1, { range: [0, 1], nudgeMultiplier: 0.01 }),
    },
    {
      onValuesChange: ({
        density,
        velocity,
        pressure,
        curl,
        radius,
      }: {
        density: number
        velocity: number
        pressure: number
        curl: number
        radius: number
      }) => {
        fluid.curlStrength = curl
        fluid.densityDissipation = density
        fluid.velocityDissipation = velocity
        fluid.pressureDissipation = pressure
        fluid.radius = radius
      },
      deps: [fluid],
    }
  )

  useFrame(() => {
    fluid.update()
  }, -10)

  return fluid
}
