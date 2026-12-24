'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { Cmdo } from './cmdo'
import Orchestra from './orchestra'

const Studio = dynamic(
  () => import('./theatre/studio').then(({ Studio }) => Studio),
  { ssr: false }
)

const Stats = dynamic(() => import('./stats').then(({ Stats }) => Stats), {
  ssr: false,
})

const GridDebugger = dynamic(
  () => import('./grid').then(({ GridDebugger }) => GridDebugger),
  { ssr: false }
)

const Minimap = dynamic(
  () => import('./minimap').then(({ Minimap }) => Minimap),
  { ssr: false }
)

function useRootClass(name: string, isOn: boolean | undefined) {
  useEffect(() => {
    document.documentElement.classList.toggle(name, Boolean(isOn))
  }, [name, isOn])
}

export function OrchestraTools() {
  const { stats, grid, studio, dev, minimap, screenshot } = useOrchestra()
  useRootClass('dev', dev)
  useRootClass('screenshot', screenshot)

  if (process.env.NODE_ENV !== 'development') return null

  return (
    <>
      <Cmdo />
      {studio && <Studio />}
      {stats && <Stats />}
      {grid && <GridDebugger />}
      {minimap && <Minimap />}
    </>
  )
}

export function useOrchestra() {
  const [state, setState] = useState<Record<string, boolean>>({})

  useEffect(
    () =>
      Orchestra.subscribe((state) => state, setState, {
        fireImmediately: true,
      }),
    []
  )

  return state
}
