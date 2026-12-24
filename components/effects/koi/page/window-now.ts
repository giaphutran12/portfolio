export interface WindowNow {
  scrollY: number
  height: number
  pixelRatio: number
  pageHeight: number
}

export const readWindow = (): WindowNow => ({
  scrollY: window.scrollY,
  height: window.innerHeight,
  pixelRatio: window.devicePixelRatio,
  pageHeight: document.documentElement.scrollHeight,
})
