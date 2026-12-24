import type { ISheet } from '@theatre/core'
import type { IStudio } from '@theatre/studio'
import { useEffect, useState } from 'react'
import { useOrchestra } from '@/lib/dev'

let studioPackage: IStudio

export function useStudio() {
  const [studio, setStudio] = useState(studioPackage)
  const { studio: hasStudio } = useOrchestra()

  useEffect(() => {
    if (!hasStudio || studioPackage) return

    import('@theatre/studio').then((pkg) => {
      studioPackage = pkg.default
      setStudio(pkg.default)
    })
  }, [hasStudio])

  return studio
}

export function useStudioCurrentObject() {
  const studio = useStudio()

  const [currentObjectAddress, setCurrentObjectAddress] = useState<
    ISheet['address'] | null
  >(null)

  useEffect(() => {
    if (!studio) return

    return studio.onSelectionChange((selection) => {
      const object = selection.find(
        ({ type }) => type === 'Theatre_SheetObject_PublicAPI'
      )
      setCurrentObjectAddress(object?.address ?? null)
    })
  }, [studio])

  return currentObjectAddress
}
