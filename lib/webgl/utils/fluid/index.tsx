import { useFrame, useThree } from '@react-three/fiber'
import { types } from '@theatre/core'
import { useEffect, useRef } from 'react'
import { useCurrentSheet } from '@/dev/theatre'
import { useTheatre } from '@/dev/theatre/hooks/use-theatre'
import { Fluid } from '@/webgl/utils/fluid/fluid-sim'

const PUSH = 8

const SETTINGS = {
  size: 256,
  dyeRes: 1024,
  velocityDissipation: 0.995,
  densityDissipation: 0.99,
  curlStrength: 35,
  radius: 0.8,
}

const CONTROLS = {
  density: types.number(0.99, { range: [0, 1], nudgeMultiplier: 0.01 }),
  velocity: types.number(0.995, { range: [0, 1], nudgeMultiplier: 0.01 }),
  pressure: types.number(0.8, { range: [0, 1], nudgeMultiplier: 0.01 }),
  curl: types.number(32, { range: [0, 100], nudgeMultiplier: 1 }),
  radius: types.number(1, { range: [0, 1], nudgeMultiplier: 0.01 }),
}

interface ScreenSize {
  width: number
  height: number
}

const screenPointOf = (event: MouseEvent | TouchEvent) => {
  const point = 'changedTouches' in event ? event.changedTouches[0] : event
  return point && { x: point.clientX, y: point.clientY }
}

function usePointerSplats(fluid: Fluid, { width, height }: ScreenSize) {
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const pushFluid = (event: MouseEvent | TouchEvent) => {
      const point = screenPointOf(event)
      if (!point) return

      const last = lastPointRef.current ?? point
      lastPointRef.current = point
      const dx = point.x - last.x
      const dy = point.y - last.y
      if (dx === 0 && dy === 0) return

      const { x, y } = point
      fluid.addSplat(x / width, 1 - y / height, dx * PUSH, dy * -PUSH)
    }

    window.addEventListener('mousemove', pushFluid, false)
    window.addEventListener('touchmove', pushFluid, false)
    return () => {
      window.removeEventListener('mousemove', pushFluid, false)
      window.removeEventListener('touchmove', pushFluid, false)
    }
  }, [fluid, width, height])
}

function useFluidControls(fluid: Fluid) {
  const sheet = useCurrentSheet()

  useTheatre(sheet, 'fluid simulation', CONTROLS, {
    onValuesChange: ({ density, velocity, pressure, curl, radius }) => {
      fluid.curlStrength = curl
      fluid.densityDissipation = density
      fluid.velocityDissipation = velocity
      fluid.pressureDissipation = pressure
      fluid.radius = radius
    },
    deps: [fluid],
  })
}

export function useFluidSim() {
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)

  const fluidRef = useRef<Fluid | null>(null)
  if (!fluidRef.current) fluidRef.current = new Fluid(gl, SETTINGS)
  const fluid = fluidRef.current

  useEffect(
    () => () => {
      fluidRef.current?.destroy()
    },
    []
  )

  usePointerSplats(fluid, size)

  useEffect(() => {
    fluid.splatMaterial.uniforms.uAspect!.value = size.width / size.height
  }, [size, fluid])

  useFluidControls(fluid)

  useFrame(() => {
    fluid.update()
  }, -10)

  return fluid
}
