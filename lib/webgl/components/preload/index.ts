'use client'

import { type RootState, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { CubeCamera, type Object3D, WebGLCubeRenderTarget } from 'three'

type Stage = Pick<RootState, 'gl' | 'scene' | 'camera'>

function revealHidden(scene: Stage['scene']): Object3D[] {
  const hidden: Object3D[] = []
  scene.traverse((object) => {
    if (object.visible || object.userData?.debug) return
    hidden.push(object)
    object.visible = true
  })
  return hidden
}

function drawAllAround({ gl, scene }: Stage) {
  const target = new WebGLCubeRenderTarget(128)
  new CubeCamera(0.01, 100000, target).update(gl, scene)
  target.dispose()
}

async function preload(stage: Stage) {
  console.log('WebGL: Preloading...')
  console.time('WebGL: Preload took:')

  const hidden = revealHidden(stage.scene)
  await stage.gl.compileAsync(stage.scene, stage.camera)
  drawAllAround(stage)
  for (const object of hidden) object.visible = false

  console.timeEnd('WebGL: Preload took:')
}

export function Preload() {
  const gl = useThree((state) => state.gl)
  const camera = useThree((state) => state.camera)
  const scene = useThree((state) => state.scene)

  useEffect(() => {
    preload({ gl, scene, camera })
  }, [camera, gl, scene])

  return null
}
