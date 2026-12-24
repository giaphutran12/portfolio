import { screens } from '@/lib/styles/config'

export function desktopVW(value: number, width: number): number {
  return (value * width) / screens.desktop.width
}

export function mobileVW(value: number, width: number): number {
  return (value * width) / screens.mobile.width
}

export function desktopVH(value: number, height: number): number {
  return (value * height) / screens.desktop.height
}

export function mobileVH(value: number, height: number): number {
  return (value * height) / screens.mobile.height
}
