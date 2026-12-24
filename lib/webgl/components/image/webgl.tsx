import { useTexture } from '@react-three/drei'
import type { Rect } from 'hamo'
import { useEffect, useRef, useState } from 'react'
import { LinearFilter, type Mesh, MeshBasicMaterial } from 'three'
import { isMeasured, useWebGLRect } from '@/webgl/hooks/use-webgl-rect'

type WebGLImageProps = {
  src: string | undefined
  rect: Rect
  visible?: boolean
}

export function WebGLImage({ src, rect, visible = true }: WebGLImageProps) {
  const meshRef = useRef<Mesh>(null!)
  const [material] = useState(() => new MeshBasicMaterial())

  useEffect(() => () => material.dispose(), [material])

  useTexture(src || '', (texture) => {
    if (!src) return

    texture.magFilter = texture.minFilter = LinearFilter
    texture.generateMipmaps = false

    material.map = texture
    material.needsUpdate = true
  })

  const isReady = isMeasured(rect)

  useWebGLRect(
    rect,
    ({ position, scale }) => {
      meshRef.current.position.copy(position)
      meshRef.current.scale.copy(scale)
      meshRef.current.updateMatrix()
    },
    { visible: visible && isReady }
  )

  if (!isReady) return null

  return (
    <mesh ref={meshRef} matrixAutoUpdate={false}>
      <planeGeometry />
      <primitive object={material} />
    </mesh>
  )
}
