import { Cloth, SOFTWARE_DRAWING } from './cloth'
import s from './field.module.css'
import { plainOpacity, sizeOf } from './place'

export function addCanvas(layer: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = s.canvas ?? ''
  layer.append(canvas)
  return canvas
}

/** One drawing of the lines, for reduced motion and old browsers. */
export function drawStill(layer: HTMLElement) {
  const canvas = addCanvas(layer)
  const context = canvas.getContext(
    '2d',
    SOFTWARE_DRAWING
  ) as CanvasRenderingContext2D | null
  if (!context) {
    console.warn('[field] no canvas here, the background stays flat')
    return () => canvas.remove()
  }
  const cloth = new Cloth(context, Math.random())
  const settle = () => {
    layer.style.opacity = String(plainOpacity())
  }
  const observer = new ResizeObserver(() => cloth.resize(sizeOf(layer)))
  observer.observe(layer)
  settle()
  window.addEventListener('scroll', settle, { passive: true })
  return () => {
    observer.disconnect()
    window.removeEventListener('scroll', settle)
    canvas.remove()
  }
}
