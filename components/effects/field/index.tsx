'use client'

import { useEffect, useRef } from 'react'
import { journey } from '@/lib/climb'
import s from './field.module.css'
import type {
  FieldMessage,
  FieldReport,
  FieldSize,
  SwimmerSpot,
} from './messages'
import { paintPlain, SOFTWARE_DRAWING } from './plain'
import { announce, SWIMMERS_EVENT } from './signal'
import { Wireframe } from './wireframe'

/** Smoke and lines are gone after this share of a screen. */
const GONE_AFTER = 1.05
const SMALL_SCREEN = 800
const FORCE_KEY = 'field-force'

/** Set localStorage 'field-force' to 'yes' to test on a machine without a GPU. */
function isForced() {
  try {
    return window.localStorage.getItem(FORCE_KEY) === 'yes'
  } catch {
    return false
  }
}

/** The page can also be shown with water from the very top: `?back=water`. */
function isOnlyWater() {
  return new URLSearchParams(window.location.search).get('back') === 'water'
}

/** 0 at the hero, 1 where the smoke has become mist and gone. */
function leavingShare() {
  if (isOnlyWater()) return 1
  const screens = journey() / window.innerHeight
  return Math.max(0, Math.min(1, (screens - 0.05) / GONE_AFTER))
}

/** Past this share of a screen the water lies over the page, not under it. */
const OVER_AFTER = 0.7

/** The waterfall is water already, and the footer has a picture of its own. */
function isElsewhere() {
  const isFull = (part: Element | null) => {
    if (!part) return false
    const { top, bottom } = part.getBoundingClientRect()
    return top <= window.innerHeight * 0.4 && bottom >= window.innerHeight * 0.6
  }
  return ['footer', '[data-falls]'].some((name) =>
    isFull(document.querySelector(name))
  )
}

function sizeOf(layer: HTMLElement): FieldSize {
  const bar = getComputedStyle(layer).getPropertyValue('--bar-height')
  return {
    width: layer.clientWidth,
    height: layer.clientHeight,
    ratio: Math.min(window.devicePixelRatio, 1.5),
    bar: Number.parseFloat(bar) || 0,
  }
}

function addCanvas(layer: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = s.canvas ?? ''
  layer.append(canvas)
  return canvas
}

/** Without real graphics the lines fade as a whole. */
const plainOpacity = () => String(Math.max(0, 1 - leavingShare() * 1.6))

/** One drawing of the lines, for reduced motion and old browsers. */
function drawStill(layer: HTMLElement) {
  const canvas = addCanvas(layer)
  const context = canvas.getContext(
    '2d',
    SOFTWARE_DRAWING
  ) as CanvasRenderingContext2D | null
  if (!context) {
    console.warn('[field] no canvas here, the background stays flat')
    return () => canvas.remove()
  }
  const wireframe = new Wireframe()
  const draw = () => {
    const { width, height, ratio } = sizeOf(layer)
    canvas.width = width * ratio
    canvas.height = height * ratio
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    wireframe.resize(width, height)
    paintPlain(context, wireframe)
  }
  const settle = () => {
    layer.style.opacity = plainOpacity()
  }
  const observer = new ResizeObserver(draw)
  observer.observe(layer)
  settle()
  window.addEventListener('scroll', settle, { passive: true })
  return () => {
    observer.disconnect()
    window.removeEventListener('scroll', settle)
    canvas.remove()
  }
}

function runInWorker(layer: HTMLElement) {
  const canvas = addCanvas(layer)
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (message: FieldMessage, transfer: Transferable[] = []) =>
    worker.postMessage(message, transfer)

  worker.addEventListener('message', ({ data }: MessageEvent<FieldReport>) => {
    layer.dataset.renderer = data.name
    announce(data.name === 'webgl')
    console.info(`[field] drawing with ${data.name}`)
    settle()
  })
  worker.addEventListener('error', () => {
    console.warn('[field] the drawing worker stopped')
    layer.dataset.renderer = 'stopped'
    announce(false)
  })

  const offscreen = canvas.transferControlToOffscreen()
  send(
    {
      type: 'start',
      canvas: offscreen,
      canForce: isForced(),
      small: window.innerWidth < SMALL_SCREEN,
    },
    [offscreen]
  )

  let scrollY = window.scrollY
  let isAway = false
  const settle = () => {
    const leaving = leavingShare()
    const isPlain = layer.dataset.renderer === 'plain'
    const shown = isPlain ? plainOpacity() : '1'
    isAway = isElsewhere() || (isPlain && leaving >= 1)
    layer.style.opacity = isAway ? '0' : shown
    const isOver = journey() > window.innerHeight * OVER_AFTER
    layer.dataset.over = isOver && !isPlain ? 'yes' : 'no'
    send({ type: 'mood', leaving, isVisible: !(document.hidden || isAway) })
    if (isAway || leaving >= 1) return
    const bodies = Array.from(
      document.querySelectorAll('[data-pushes-field]'),
      (element) => element.getBoundingClientRect()
    )
      .filter(({ top, bottom }) => bottom > 0 && top < window.innerHeight)
      .map(({ left, top, right, bottom }) => ({ left, top, right, bottom }))
    send({ type: 'bodies', bodies })
  }
  const onScroll = () => {
    const by = window.scrollY - scrollY
    scrollY = window.scrollY
    settle()
    if (by !== 0 && leavingShare() < 1) send({ type: 'scroll', by })
  }
  /** A mouse moves more often than the screen draws. Nothing of it is lost. */
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || isAway) return
    const between = event.getCoalescedEvents?.() ?? []
    const all = between.length > 0 ? between : [event]
    send({
      type: 'trace',
      places: all.flatMap(({ clientX, clientY }) => [clientX, clientY]),
    })
  }
  const onTouch = ({ touches }: TouchEvent) => {
    const touch = touches[0]
    if (!touch || isAway) return
    send({ type: 'trace', places: [touch.clientX, touch.clientY] })
  }
  const onLeave = () => send({ type: 'leave' })
  const onDown = ({ clientX: x, clientY: y, isPrimary }: PointerEvent) => {
    if (isPrimary && !isAway) send({ type: 'drop', x, y })
  }
  const onSwimmers = ({ detail }: CustomEvent<readonly SwimmerSpot[]>) =>
    send({ type: 'swimmers', swimmers: detail })

  const observer = new ResizeObserver(() =>
    send({ type: 'resize', size: sizeOf(layer) })
  )
  observer.observe(layer)
  settle()

  const passive = { passive: true } as const
  window.addEventListener('scroll', onScroll, passive)
  window.addEventListener('pointermove', onMove, passive)
  window.addEventListener('pointerdown', onDown, passive)
  window.addEventListener('touchstart', onTouch, passive)
  window.addEventListener('touchmove', onTouch, passive)
  window.addEventListener('touchend', onLeave, passive)
  window.addEventListener('touchcancel', onLeave, passive)
  window.addEventListener(SWIMMERS_EVENT, onSwimmers)
  document.documentElement.addEventListener('pointerleave', onLeave)
  document.addEventListener('visibilitychange', settle)

  return () => {
    observer.disconnect()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerdown', onDown)
    window.removeEventListener('touchstart', onTouch)
    window.removeEventListener('touchmove', onTouch)
    window.removeEventListener('touchend', onLeave)
    window.removeEventListener('touchcancel', onLeave)
    window.removeEventListener(SWIMMERS_EVENT, onSwimmers)
    announce(false)
    document.documentElement.removeEventListener('pointerleave', onLeave)
    document.removeEventListener('visibilitychange', settle)
    worker.terminate()
    canvas.remove()
  }
}

/** Waits for the first paint and a quiet moment before drawing anything. */
function whenQuiet(run: () => void) {
  let cancel = () => undefined as undefined
  const wait = () => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 1500 })
      cancel = () => void window.cancelIdleCallback(id)
    } else {
      const id = setTimeout(run, 200)
      cancel = () => void clearTimeout(id)
    }
  }
  if (document.readyState === 'complete') wait()
  else window.addEventListener('load', wait, { once: true })
  return () => {
    window.removeEventListener('load', wait)
    cancel()
  }
}

export function Field() {
  const layerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    let end: (() => void) | undefined

    const cancel = whenQuiet(() => {
      const isStill = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches
      const canUseWorker =
        typeof Worker !== 'undefined' &&
        'transferControlToOffscreen' in HTMLCanvasElement.prototype
      if (isStill || !canUseWorker) {
        announce(false)
        end = drawStill(layer)
      } else end = runInWorker(layer)
    })
    return () => {
      cancel()
      end?.()
    }
  }, [])

  return <div ref={layerRef} className={s.layer} aria-hidden="true" />
}
