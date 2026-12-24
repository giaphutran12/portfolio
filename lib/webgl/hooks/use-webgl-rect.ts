import { useThree } from '@react-three/fiber'
import type { Rect } from 'hamo'
import { useLenis } from 'lenis/react'
import { useEffect, useEffectEvent, useRef } from 'react'
import { Euler, Vector3 } from 'three'
import { useTransform } from '@/hooks/use-transform'

interface WebGLTransform {
  position: Vector3
  rotation: Euler
  scale: Vector3
  isVisible: boolean
}

interface UseWebGLRectOptions {
  visible?: boolean
}

type MeasuredRect = Rect &
  Required<Pick<Rect, 'top' | 'left' | 'width' | 'height'>>

export const isMeasured = (rect: Rect): rect is MeasuredRect =>
  rect.top !== undefined &&
  rect.left !== undefined &&
  rect.width !== undefined &&
  rect.height !== undefined

interface Scrolled {
  scroll: number
  size: { width: number; height: number }
  moved: ReturnType<ReturnType<typeof useTransform>>
}

function follow(
  transform: WebGLTransform,
  { top, left, width, height }: MeasuredRect,
  { scroll, size, moved: { translate, scale } }: Scrolled
) {
  const { position } = transform
  transform.isVisible =
    scroll > top - size.height + translate.y &&
    scroll < top + translate.y + height

  position.x = -size.width / 2 + (left + width / 2)
  position.y = size.height / 2 - (top + height / 2) + scroll - translate.y
  transform.scale.x = width * scale.x
  transform.scale.y = height * scale.y
}

export function useWebGLRect(
  rect: Rect,
  onUpdate?: (transform: WebGLTransform) => void,
  { visible = true }: UseWebGLRectOptions = {}
) {
  const size = useThree((state) => state.size)
  const lenis = useLenis()
  const getTransform = useTransform()

  const transformRef = useRef<WebGLTransform>({
    position: new Vector3(0, 0, 0),
    rotation: new Euler(0, 0, 0),
    scale: new Vector3(1, 1, 1),
    isVisible: true,
  })

  const handleUpdate = useEffectEvent(() => {
    if (!(visible && isMeasured(rect))) return

    const scroll = lenis ? Math.floor(lenis.scroll) : window.scrollY
    follow(transformRef.current, rect, { scroll, size, moved: getTransform() })
    onUpdate?.(transformRef.current)
  })

  useTransform(handleUpdate, [])

  useLenis(handleUpdate, [])

  useEffect(() => {
    if (lenis) return

    handleUpdate()
    window.addEventListener('scroll', handleUpdate, false)

    return () => {
      window.removeEventListener('scroll', handleUpdate, false)
    }
  }, [lenis])

  return () => transformRef.current
}
