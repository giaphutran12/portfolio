import { useFrame, useThree } from '@react-three/fiber'
import { CopyPass, EffectComposer, RenderPass } from 'postprocessing'
import { useEffect, useState } from 'react'
import { HalfFloatType } from 'three'

const WIDEST_SHARP_SCREEN = 2048

function useComposer() {
  const gl = useThree((state) => state.gl)
  const viewport = useThree((state) => state.viewport)
  const { isWebGL2, maxSamples } = gl.capabilities
  const needsSmoothing = isWebGL2 && viewport.dpr < 2

  const [composer] = useState(
    () =>
      new EffectComposer(gl, {
        multisampling: needsSmoothing ? maxSamples : 0,
        frameBufferType: HalfFloatType,
      })
  )
  return composer
}

function usePasses(composer: EffectComposer) {
  const camera = useThree((state) => state.camera)
  const scene = useThree((state) => state.scene)

  useEffect(() => {
    const passes = [new RenderPass(scene, camera), new CopyPass()]
    for (const pass of passes) composer.addPass(pass)

    return () => {
      for (const pass of passes) composer.removePass(pass)
      for (const pass of passes) pass.dispose()
    }
  }, [composer, scene, camera])
}

function useScreenSize(composer: EffectComposer) {
  const setDpr = useThree((state) => state.setDpr)
  const size = useThree((state) => state.size)

  useEffect(() => {
    const isWide = size.width > WIDEST_SHARP_SCREEN
    setDpr(isWide ? 1 : Math.min(window.devicePixelRatio, 2))
    composer.setSize(size.width, size.height)
  }, [composer, size, setDpr])
}

export function PostProcessing() {
  console.log('WebGL: PostProcessing enabled')

  const composer = useComposer()
  usePasses(composer)
  useEffect(() => () => composer.dispose(), [composer])
  useScreenSize(composer)
  useFrame((_, deltaTime) => {
    composer.render(deltaTime)
  }, Number.POSITIVE_INFINITY)

  return null
}
