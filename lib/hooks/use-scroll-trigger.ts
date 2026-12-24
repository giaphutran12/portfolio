'use client'

import { type Rect, useLazyState, useWindowSize } from 'hamo'
import { useLenis } from 'lenis/react'
import { useEffect, useEffectEvent } from 'react'
import { useTransform } from '@/hooks/use-transform'
import { useOrchestra } from '@/lib/dev'
import { useMinimap } from '@/lib/dev/minimap'
import { clamp, mapRange } from '@/utils/math'

type End = 'start' | 'end'

interface MarkerLook {
  end: End
  color: string
  isFixed: boolean
}

const markerStyle = ({ end, color, isFixed }: MarkerLook) => `
  position: ${isFixed ? 'fixed' : 'absolute'};
  top: 0px;
  left: ${isFixed ? '50%' : '10%'};
  right: ${isFixed ? '10%' : '50%'};
  text-align: ${isFixed ? 'left' : 'right'};
  z-index: var(--z-preview);
  color: ${color};
  ${end === 'start' ? 'border-top' : 'border-bottom'}: 1px solid ${color};
  transform: translateY(${end === 'start' ? '0%' : '-100%'});
  font-size: 24px;
  font-family: Arial, sans-serif;
  text-transform: uppercase;
  pointer-events: none;
`

const labelStyle = (end: End) => `
  position: absolute;
  padding: 8px;
  ${end === 'start' ? 'left' : 'right'}: 0;
`

function makeMarker(look: MarkerLook, words: string): HTMLElement {
  const marker = document.createElement('div')
  const label = document.createElement('div')
  marker.style.cssText = markerStyle(look)
  label.style.cssText = labelStyle(look.end)
  label.innerText = words
  marker.appendChild(label)
  return marker
}

function useMarker(id: string, end: End, isFixed: boolean, isVisible: boolean) {
  const color = end === 'start' ? 'green' : 'red'
  const showOnMinimap = useMinimap({ color })
  const { minimap } = useOrchestra()

  useEffect(() => {
    if (!(minimap && isVisible)) return
    const words = `${isFixed ? 'viewport' : id} ${end}`
    const marker = makeMarker({ end, color, isFixed }, words)
    showOnMinimap(marker)
    document.documentElement.appendChild(marker)
    return () => marker.remove()
  }, [color, end, isFixed, id, isVisible, showOnMinimap, minimap])
}

function useMarkers(id: string, isVisible: boolean) {
  useMarker(id, 'start', false, isVisible)
  useMarker(id, 'end', false, isVisible)
  useMarker(id, 'start', true, isVisible)
  useMarker(id, 'end', true, isVisible)
}

type TriggerPosition = 'top' | 'center' | 'bottom' | number
type TriggerPositionCombination = `${TriggerPosition} ${TriggerPosition}`

export type UseScrollTriggerOptions = {
  rect?: Rect
  start?: TriggerPositionCombination
  end?: TriggerPositionCombination
  id?: string
  offset?: number
  disabled?: boolean
  markers?: boolean
  onEnter?: ({ progress }: { progress: number }) => void
  onLeave?: ({ progress }: { progress: number }) => void
  onProgress?: (progress: {
    height: number
    isActive: boolean
    progress: number
    lastProgress: number
    steps: number[]
  }) => void
  steps?: number
}

interface Box {
  top: number
  center: number
  bottom: number
}

const boxOf = (top = 0, height = 0, bottom = 0): Box => ({
  top,
  center: top + height * 0.5,
  bottom,
})

function pixelsAt(position: string, box: Box): number {
  if (position === 'top') return box.top
  if (position === 'center') return box.center
  if (position === 'bottom') return box.bottom
  return Number.parseFloat(position)
}

function scrollWhere(
  meeting: TriggerPositionCombination,
  element: Box,
  viewport: Box
): number {
  const [onElement = '', onViewport = ''] = meeting.split(' ')
  return pixelsAt(onElement, element) - pixelsAt(onViewport, viewport)
}

const clampShare = (progress: number) => clamp(0, progress, 1)

const hasEntered = (now: number, last: number) =>
  (now >= 0 && last < 0) || (now <= 1 && last > 1)

const hasLeft = (now: number, last: number) =>
  (now < 0 && last >= 0) || (now > 1 && last <= 1)

const stepsAt = (progress: number, steps: number) =>
  Array.from({ length: steps }, (_, i) =>
    clampShare(mapRange(i / steps, (i + 1) / steps, progress, 0, 1))
  )

export function useScrollTrigger(
  {
    rect,
    start = 'bottom bottom',
    end = 'top top',
    id = '',
    offset = 0,
    disabled = false,
    markers = false,
    onEnter,
    onLeave,
    onProgress,
    steps = 1,
  }: UseScrollTriggerOptions,
  deps: unknown[] = []
) {
  const getTransform = useTransform()
  const lenis = useLenis()
  useMarkers(id, markers)

  const { height: windowHeight = 0 } = useWindowSize()
  const isReady = rect?.top !== undefined
  const viewport = boxOf(0, windowHeight, windowHeight)
  const element = boxOf(rect?.top, rect?.height, rect?.bottom)
  const startValue = scrollWhere(start, element, viewport) + offset
  const endValue = scrollWhere(end, element, viewport) + offset

  const handleChange = useEffectEvent((progress: number, last: number) => {
    const share = clampShare(progress)
    if (hasEntered(progress, last)) onEnter?.({ progress: share })
    if (share !== clampShare(last)) {
      onProgress?.({
        height: endValue - startValue,
        isActive: progress >= 0 && progress <= 1,
        progress: share,
        lastProgress: last,
        steps: stepsAt(progress, steps),
      })
    }
    if (hasLeft(progress, last)) onLeave?.({ progress: share })
  })

  const [setProgress] = useLazyState<number>(
    Number.NaN,
    (progress: number, last: number | undefined) => {
      if (Number.isNaN(progress) || last === undefined) return
      handleChange(progress, last)
    },
    [endValue, startValue, steps]
  )

  const update = useEffectEvent(() => {
    if (disabled || !isReady) return
    const scroll = lenis ? Math.floor(lenis.scroll) : window.scrollY
    const seen = scroll - getTransform().translate.y
    setProgress(mapRange(startValue, endValue, seen, 0, 1))
  })

  useLenis(update)

  useEffect(() => {
    if (lenis) return
    update()
    window.addEventListener('scroll', update, false)
    return () => window.removeEventListener('scroll', update, false)
  }, [lenis, ...deps])

  useTransform(update)

  // biome-ignore lint/correctness/useExhaustiveDependencies: necessary to run update on deps change
  useEffect(update, [update, ...deps])
}
