'use client'

import {
  createContext,
  type ReactNode,
  type Ref,
  useContext,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
} from 'react'

const DEFAULT_TRANSFORM = {
  translate: {
    x: 0,
    y: 0,
    z: 0,
  },
  rotate: {
    x: 0,
    y: 0,
    z: 0,
  },
  scale: {
    x: 1,
    y: 1,
    z: 1,
  },
  clip: {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  userData: {} as Record<string | number, unknown>,
}

type Transform = typeof DEFAULT_TRANSFORM
type TransformCallback = (transform: Transform) => void
type Axes = Transform['translate']
type SetAxes = (x?: number, y?: number, z?: number) => void

type TransformRef = {
  setTranslate: SetAxes
  setRotate: SetAxes
  setScale: SetAxes
  setClip: (clip: Partial<Transform['clip']>) => void
}

type TransformContextType = Omit<TransformRef, 'setClip'> & {
  getTransform: () => Transform
  addCallback: (callback: TransformCallback) => void
  removeCallback: (callback: TransformCallback) => void
  setClip: (clip?: Partial<Transform['clip']>) => void
  setUserData: (key: string | number, value: unknown) => void
}

export const TransformContext = createContext<TransformContextType>({
  getTransform: () => structuredClone(DEFAULT_TRANSFORM),
  addCallback: () => {},
  removeCallback: () => {},
  setTranslate: () => {},
  setRotate: () => {},
  setScale: () => {},
  setClip: () => {},
  setUserData: () => {},
})

const added = (a: Axes, b: Axes): Axes => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
})

const multiplied = (a: Axes, b: Axes): Axes => ({
  x: a.x * b.x,
  y: a.y * b.y,
  z: a.z * b.z,
})

function combine(parent: Transform, own: Transform): Transform {
  const { translate, rotate, scale, clip, userData } = structuredClone(parent)
  return {
    translate: added(translate, own.translate),
    rotate: added(rotate, own.rotate),
    scale: multiplied(scale, own.scale),
    clip,
    userData: { ...own.userData, ...userData },
  }
}

function replaceNumbers<T extends Record<string, number>>(old: T, next: T): T {
  const given = Object.entries(next).filter(([, value]) => !Number.isNaN(value))
  return { ...old, ...Object.fromEntries(given) }
}

function useCallbacks() {
  const callbacksRef = useRef<TransformCallback[]>([])

  return {
    addCallback: (callback: TransformCallback) => {
      callbacksRef.current.push(callback)
    },
    removeCallback: (callback: TransformCallback) => {
      callbacksRef.current = callbacksRef.current.filter(
        (each) => each !== callback
      )
    },
    callAll: (getTransform: () => Transform) => {
      for (const callback of callbacksRef.current) callback(getTransform())
    },
  }
}

type TransformProviderProps = {
  children: ReactNode
  ref?: Ref<TransformRef>
}

export function TransformProvider({ children, ref }: TransformProviderProps) {
  const parentRef = useRef(structuredClone(DEFAULT_TRANSFORM))
  const ownRef = useRef(structuredClone(DEFAULT_TRANSFORM))
  const { addCallback, removeCallback, callAll } = useCallbacks()

  const getTransform = () => combine(parentRef.current, ownRef.current)
  const update = useEffectEvent(() => callAll(getTransform))

  const change = (part: Partial<Transform>) => {
    ownRef.current = { ...ownRef.current, ...part }
    update()
  }

  const setters = {
    setTranslate: (x = 0, y = 0, z = 0) =>
      change({
        translate: replaceNumbers(ownRef.current.translate, { x, y, z }),
      }),
    setRotate: (x = 0, y = 0, z = 0) =>
      change({ rotate: replaceNumbers(ownRef.current.rotate, { x, y, z }) }),
    setScale: (x = 1, y = 1, z = 1) =>
      change({ scale: replaceNumbers(ownRef.current.scale, { x, y, z }) }),
    setClip: ({ top = 0, right = 0, bottom = 0, left = 0 } = {}) =>
      change({
        clip: replaceNumbers(ownRef.current.clip, { top, right, bottom, left }),
      }),
    setUserData: (key: string | number, value: unknown) =>
      change({ userData: { ...ownRef.current.userData, [key]: value } }),
  }

  useTransform((transform) => {
    parentRef.current = structuredClone(transform)
    update()
  })

  useImperativeHandle(ref, () => setters)

  return (
    <TransformContext
      value={{ getTransform, addCallback, removeCallback, ...setters }}
    >
      {children}
    </TransformContext>
  )
}

export function useTransform(
  callback?: TransformCallback,
  deps = [] as unknown[]
) {
  const { getTransform, addCallback, removeCallback } =
    useContext(TransformContext)

  useEffect(() => {
    if (!callback) return

    addCallback(callback)
    return () => removeCallback(callback)
  }, [callback, addCallback, removeCallback, ...deps])

  return getTransform
}
