'use client'

import { getProject, type IProject, type ISheet, onChange } from '@theatre/core'
import {
  createContext,
  type PropsWithChildren,
  type Ref,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

const TheatreProjectContext = createContext<IProject | undefined>(undefined)

async function fetchProject(id: string, config: string) {
  const response = await fetch(config)
  return getProject(id, { state: await response.json() })
}

function useTheatreProject(id: string, config: string) {
  const [project, setProject] = useState<IProject>()
  const isLoadingRef = useRef(false)

  useEffect(() => {
    if (!project) return

    isLoadingRef.current = false
    window.THEATRE_PROJECT_ID = project.address.projectId
    console.log(`Theatre: project ${id} loaded`)
  }, [project, id])

  useLayoutEffect(() => {
    const showWhenReady = (loaded: IProject) =>
      loaded.ready.then(() => setProject(loaded))

    if (!config) {
      showWhenReady(getProject(id))
      return
    }
    if (isLoadingRef.current) return

    console.log(`Theatre: project ${id} loading...`)
    isLoadingRef.current = true
    fetchProject(id, config).then((loaded) => {
      if (loaded.isReady) setProject(loaded)
      else showWhenReady(loaded)
    })
  }, [config, id])

  return project
}

type TheatreProjectProviderProps = {
  id: string
  config: string
}

export function TheatreProjectProvider({
  children,
  id,
  config,
}: PropsWithChildren<TheatreProjectProviderProps>) {
  const project = useTheatreProject(id, config)

  return (
    <TheatreProjectContext.Provider value={project}>
      {children}
    </TheatreProjectContext.Provider>
  )
}

export function useCurrentProject() {
  return useContext(TheatreProjectContext)
}

export const SheetContext = createContext<ISheet | undefined>(undefined)

export function useSheet(sheetId?: string, instanceId?: string) {
  const project = useCurrentProject()
  const currentSheet = useContext(SheetContext)

  return useMemo(
    () => (sheetId ? project?.sheet(sheetId, instanceId) : currentSheet),
    [project, sheetId, instanceId, currentSheet]
  )
}

export function useSheetDuration(sheet: ISheet) {
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    if (!sheet) return

    return onChange(sheet.sequence.pointer.length, (length) =>
      setDuration(length)
    )
  }, [sheet])

  return duration
}

type SheetProviderProps = {
  id: ISheet['address']['sheetId'] | string | undefined
  instance?: ISheet['address']['sheetInstanceId'] | undefined
  ref?: Ref<ISheet | undefined>
}

export function SheetProvider({
  children,
  id,
  instance,
  ref,
}: PropsWithChildren<SheetProviderProps>) {
  const sheet = useSheet(id, instance)

  useImperativeHandle(ref, () => sheet, [sheet])

  return <SheetContext.Provider value={sheet}>{children}</SheetContext.Provider>
}

export function useCurrentSheet() {
  return useContext(SheetContext)
}
