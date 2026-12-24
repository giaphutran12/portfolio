import { OrthographicCamera } from '@react-three/drei'
import { type ComponentType, Suspense } from 'react'
import { SheetProvider } from '@/lib/dev/theatre'
import { FlowmapProvider } from '../flowmap-provider'
import { PostProcessing } from '../postprocessing'
import { Preload } from '../preload'
import { RAF } from '../raf'

export const SCENE_CANVAS = {
  orthographic: true,
  frameloop: 'never',
  linear: true,
  flat: true,
  eventPrefix: 'client',
  resize: { scroll: false, debounce: 500 },
} as const

interface SceneProps {
  render: boolean
  postprocessing: boolean
  Content: ComponentType
}

export function Scene({ render, postprocessing, Content }: SceneProps) {
  return (
    <SheetProvider id="webgl">
      <OrthographicCamera
        makeDefault
        position={[0, 0, 5000]}
        near={0.001}
        far={10000}
        zoom={1}
      />
      <RAF render={render} />
      <FlowmapProvider>
        {postprocessing && <PostProcessing />}
        <Suspense>
          <Content />
        </Suspense>
      </FlowmapProvider>
      <Preload />
    </SheetProvider>
  )
}
