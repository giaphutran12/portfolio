import { types } from '@theatre/core'
import { useRef } from 'react'
import type { Group as ThreeGroup } from 'three'
import { useCurrentSheet } from '.'
import { useTheatre } from './hooks/use-theatre'

type Triple = [number, number, number]

const nudgeable = (value: number) =>
  types.number(value, { nudgeMultiplier: 0.01 })

const axes = ([x, y, z]: Triple) => ({
  x: nudgeable(x),
  y: nudgeable(y),
  z: nudgeable(z),
})

type GroupProps = {
  children: React.ReactNode
  theatreKey: string
  position?: Triple
  rotation?: Triple
  scale?: Triple
}

export function Group({
  children,
  theatreKey,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
}: GroupProps) {
  const groupRef = useRef<ThreeGroup>(null!)
  const sheet = useCurrentSheet()
  const config = {
    position: axes(position),
    rotation: axes(rotation),
    scale: axes(scale),
    visible: true,
  }

  useTheatre(sheet, theatreKey, config, {
    onValuesChange: ({ position, rotation, scale, visible }) => {
      const group = groupRef.current
      if (!group) return

      group.visible = visible
      group.position.set(position.x, position.y, position.z)
      group.rotation.set(rotation.x, rotation.y, rotation.z)
      group.scale.set(scale.x, scale.y, scale.z)
      group.updateMatrix()
    },
  })

  return (
    <group matrixAutoUpdate={false} ref={groupRef}>
      {children}
    </group>
  )
}
