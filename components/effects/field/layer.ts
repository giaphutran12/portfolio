import { Cloth, SOFTWARE_DRAWING } from './cloth'
import s from './field.module.css'
import type { FieldSize } from './messages'
import { plainOpacity, sizeOf } from './place'

export class Layer {
  protected readonly element: HTMLElement
  protected readonly canvas = document.createElement('canvas')
  protected readonly gone = new AbortController()
  private observer: ResizeObserver | null = null

  constructor(element: HTMLElement) {
    this.element = element
    this.canvas.className = s.canvas ?? ''
    element.append(this.canvas)
  }

  end() {
    this.observer?.disconnect()
    this.gone.abort()
    this.canvas.remove()
  }

  protected watchSize(onSize: (size: FieldSize) => void) {
    this.observer = new ResizeObserver(() => onSize(sizeOf(this.element)))
    this.observer.observe(this.element)
  }
}

/** One drawing of the lines, for reduced motion and old browsers. */
export class StillLayer extends Layer {
  constructor(element: HTMLElement) {
    super(element)
    const context = this.canvas.getContext(
      '2d',
      SOFTWARE_DRAWING
    ) as CanvasRenderingContext2D | null
    if (!context) {
      console.warn('[field] no canvas here, the background stays flat')
      return
    }
    const cloth = new Cloth(context, Math.random())
    this.watchSize((size) => cloth.resize(size))
    this.settle()
    const { signal } = this.gone
    window.addEventListener('scroll', this.settle, { passive: true, signal })
  }

  private settle = () => {
    this.element.style.opacity = String(plainOpacity())
  }
}
