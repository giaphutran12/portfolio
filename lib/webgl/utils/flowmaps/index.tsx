import { useFrame, useThree } from '@react-three/fiber'
import { types } from '@theatre/core'
import { useEffect, useRef } from 'react'
import { useCurrentSheet } from '@/dev/theatre'
import { useTheatre } from '@/dev/theatre/hooks/use-theatre'
import { Flowmap } from '@/webgl/utils/flowmaps/flowmap-sim'

const CONTROLS = {
  falloff: types.number(0.2, { range: [0, 1], nudgeMultiplier: 0.01 }),
  dissipation: types.number(0.98, { range: [0, 1], nudgeMultiplier: 0.01 }),
}

export function useFlowmapSim() {
  const sheet = useCurrentSheet()
  const gl = useThree((state) => state.gl)

  const flowmapRef = useRef<Flowmap | null>(null)
  if (!flowmapRef.current) flowmapRef.current = new Flowmap(gl, { size: 128 })
  const flowmap = flowmapRef.current

  useEffect(
    () => () => {
      flowmapRef.current?.destroy()
    },
    []
  )

  useTheatre(sheet, 'flowmap', CONTROLS, {
    onValuesChange: ({ falloff, dissipation }) => {
      flowmap.falloff = falloff
      flowmap.dissipation = dissipation
    },
    deps: [flowmap],
  })

  useFrame(() => {
    flowmap.update()
  }, -10)

  return flowmap
}
