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

export function useWebGLRect(
  rect: Rect,
  onUpdate?: (transform: WebGLTransform) => void,
  options: UseWebGLRectOptions = {}
) {
  const { visible = true } = options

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
    if (!visible) return

    const { translate, scale } = getTransform()
    const scroll = lenis ? Math.floor(lenis.scroll) : window.scrollY
    const transform = transformRef.current

    if (
      rect.top === undefined ||
      rect.height === undefined ||
      rect.left === undefined ||
      rect.width === undefined
    ) {
      return
    }

    transform.isVisible =
      scroll > rect.top - size.height + translate.y &&
      scroll < rect.top + translate.y + rect.height

    transform.position.x = -size.width / 2 + (rect.left + rect.width / 2)
    transform.position.y =
      size.height / 2 - (rect.top + rect.height / 2) + scroll - translate.y
    transform.scale.x = rect.width * scale.x
    transform.scale.y = rect.height * scale.y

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

  function get() {
    return transformRef.current
  }

  return get
}
