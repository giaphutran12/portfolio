'use client'

import { useWindowSize } from 'hamo'
import { type RefObject, useEffect, useId, useRef, useState } from 'react'
import { useTempus } from 'tempus/react'
import { create } from 'zustand'
import s from './minimap.module.css'

type MinimapEntry = {
  element: HTMLElement
  color: string
}

type MinimapStore = {
  list: Record<string, MinimapEntry>
}

const useMinimapStore = create<MinimapStore>(() => ({
  list: {},
}))

const addEntry = (id: string, entry: MinimapEntry) =>
  useMinimapStore.setState(({ list }) => ({ list: { ...list, [id]: entry } }))

const removeEntry = (id: string) =>
  useMinimapStore.setState(({ list: { [id]: _removed, ...list } }) => ({
    list,
  }))

export function useMinimap({ color = 'blue' } = {}) {
  const [element, setElement] = useState<HTMLElement | null>()
  const id = useId()

  useEffect(() => {
    if (!element) return

    addEntry(id, { element, color })
    return () => removeEntry(id)
  }, [id, element, color])

  return setElement
}

function placeMarker(marker: HTMLElement, element: HTMLElement) {
  const { top, left, width } = element.getBoundingClientRect()
  marker.style.setProperty('--top', `${top / window.innerHeight}`)
  marker.style.left = `${(left / window.innerWidth) * 100}%`
  marker.style.width = `${(width / window.innerWidth) * 100}%`
}

function Marker({ element, color }: MinimapEntry) {
  const markerRef = useRef<HTMLDivElement>(null)

  useTempus(() => {
    if (element && markerRef.current) placeMarker(markerRef.current, element)
  })

  return (
    <div
      ref={markerRef}
      className={s.marker}
      style={{ backgroundColor: color }}
    />
  )
}

function useBodyRatio() {
  const [ratio, setRatio] = useState('1')

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setRatio((width / height).toFixed(2))
    })

    observer.observe(document.body)
    return () => observer.disconnect()
  }, [])

  return ratio
}

const scrollProgress = () =>
  window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)

function useProgressStyle(elementRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const showProgress = () =>
      elementRef.current?.style.setProperty('--progress', `${scrollProgress()}`)

    window.addEventListener('scroll', showProgress)
    return () => window.removeEventListener('scroll', showProgress)
  }, [elementRef])
}

export function Minimap() {
  const elementRef = useRef<HTMLDivElement>(null)
  const bodyRatio = useBodyRatio()
  useProgressStyle(elementRef)

  const { width = 0, height = 0 } = useWindowSize()
  const entries = Object.entries(useMinimapStore((state) => state.list))

  return (
    <div
      ref={elementRef}
      style={{
        '--viewport-ratio': width / height,
        '--body-ratio': bodyRatio,
      }}
      className={s.minimap}
    >
      <div className={s.body} />
      <div className={s.markers}>
        {entries.map(([key, { element, color }]) => (
          <Marker key={key} element={element} color={color} />
        ))}
      </div>
    </div>
  )
}
